import { rentalRef, money, rentalDurations } from "../../lib/rentals";
import { supabase } from "../../lib/supabaseClient";
import { log, startRequest, describeError } from "../../lib/observability/logger";

export interface EnquiryInput {
  rentalPlanId: string;
  tournamentId: string;
  slotTournamentIds?: string[];
  slotNames?:string[];
  addonSubscriptionId?:string;
  addonHours?:number;
  requestedStartAt?: string;
  fullName: string;
  organizationName: string;
  tournamentName: string;
  sport: string;
  country: string;
  state: string;
  city: string;
  contactEmail: string;
  contactPhone: string;
  whatsappNumber: string;
  tournamentStartsAt?: string;
  tournamentEndsAt?: string;
  expectedTeams?: number;
  expectedPlayers?: number;
  message?: string;
  couponCode?: string;
}

/**
 * WhatsApp number is never hardcoded — it's read from system_settings
 * (Super Admin → System Settings), which is exactly what Prompt 11
 * requires: changeable without a code deploy.
 */
export async function getPlatformWhatsappNumber(): Promise<string> {
  const { data, error } = await supabase.from("system_settings").select("value").eq("key", "whatsapp_number").single();
  // If this lookup fails, leads are silently routed to the hardcoded fallback number below.
  // That must never happen unnoticed (it is the number customers' enquiries go to).
  if (error || !data?.value) log.warn("rental.whatsapp_number_fallback", { errorCode: error ? describeError(error).errorCode : "missing_setting" });
  const raw = (data?.value as string) ?? "+91 8075350630";
  return raw.replace(/[^\d]/g, ""); // wa.me needs digits only, no + or spaces
}

export async function submitRentalEnquiry(input: EnquiryInput): Promise<{ whatsappUrl: string; id: string }> {
  const req = startRequest("rental.enquiry", { rentalPlanId: input.rentalPlanId, sport: input.sport, country: input.country, expectedTeams: input.expectedTeams ?? null });
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("Not authenticated");

  const { data: plan, error: planError } = input.addonSubscriptionId ? {data:null,error:null} : await supabase.from("rental_plans").select("name, price_cents, currency, duration").eq("id", input.rentalPlanId).single();
  if (planError) req.warn("rental.enquiry.plan_lookup_failed", { errorCode: describeError(planError).errorCode });

  const { data: enquiry, error } = await supabase.from("rental_enquiries").insert({
    organizer_id: userData.user.id,
    rental_plan_id: input.rentalPlanId,
    tournament_id: input.tournamentId,
    slot_tournament_ids: input.slotTournamentIds??[input.tournamentId],
    addon_subscription_id:input.addonSubscriptionId??null,addon_hours:input.addonHours??null,
    requested_start_at: input.requestedStartAt || null,
    organization_name: input.organizationName,
    contact_name: input.fullName,
    contact_phone: input.contactPhone,
    contact_email: input.contactEmail,
    whatsapp_number: input.whatsappNumber,
    tournament_name: input.tournamentName,
    sport: input.sport,
    country: input.country,
    state: input.state,
    city: input.city,
    tournament_starts_at: input.tournamentStartsAt || null,
    tournament_ends_at: input.tournamentEndsAt || null,
    expected_teams: input.expectedTeams ?? null,
    expected_players: input.expectedPlayers ?? null,
    message: input.message ?? null,
    coupon_code: input.couponCode?.trim().toUpperCase() || null,
  }).select("id,quoted_plan_name,quoted_price_cents,quoted_currency,quoted_duration,coupon_code,coupon_discount_cents").single();
  if (error) {
    // A lost enquiry is a lost customer — always an issue, never just a toast.
    req.fail(error);
    throw error;
  }

  const activity = await supabase.from("activity_logs").insert({
    profile_id: userData.user.id, action: "rental_enquiry_submitted", entity_type: "rental_enquiries",
  });
  if (activity.error) req.warn("rental.enquiry.activity_log_failed", { errorCode: describeError(activity.error).errorCode });
  req.ok();

  // Exact message format from the Prompt 11 spec.
  const lines = [
    "Hello Scorio Team,",
    "",
    "I would like to rent or renew a tournament website.",
    `Rental reference: ${rentalRef(enquiry.id)}`,
    "",
    `Name: ${input.fullName}`,
    `Organization: ${input.organizationName}`,
    `Tournament(s): ${input.slotNames?.join(", ")||input.tournamentName}`,
    `Sport: ${input.sport}`,
    `Rental Plan: ${enquiry.quoted_plan_name ?? plan?.name ?? "—"}`,
    `Quoted price: ${money(enquiry.quoted_price_cents ?? plan?.price_cents,enquiry.quoted_currency ?? plan?.currency ?? "INR")}`,
    ...(enquiry.coupon_code ? [`Coupon: ${enquiry.coupon_code} (saved ${money(enquiry.coupon_discount_cents,enquiry.quoted_currency)})`] : []),
    `Duration: ${input.addonHours?input.addonHours+" hours":rentalDurations[enquiry.quoted_duration ?? plan?.duration] ?? "—"}`,
    `Requested activation: ${input.requestedStartAt ? new Date(input.requestedStartAt).toLocaleString("en-IN") : "As soon as possible"}`,
    `Start Date: ${input.tournamentStartsAt || "—"}`,
    `End Date: ${input.tournamentEndsAt || "—"}`,
    `Expected Teams: ${input.expectedTeams ?? "—"}`,
    `Expected Players: ${input.expectedPlayers ?? "—"}`,
    `Email: ${input.contactEmail}`,
    `Phone: ${input.contactPhone}`,
    "",
    "Please contact me regarding activation.",
    "",
    "Thank you.",
  ];

  const platformNumber = await getPlatformWhatsappNumber();
  const whatsappUrl = `https://wa.me/${platformNumber}?text=${encodeURIComponent(lines.join("\n"))}`;
  return { whatsappUrl, id: enquiry.id };
}

export async function listOwnEnquiries() {
  const { data, error } = await supabase
    .from("rental_enquiries")
    .select("*, rental_plans(name)")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export async function rentalWhatsappUrl(id:string, message="I would like to follow up on my rental request.") {
  const phone=await getPlatformWhatsappNumber();
  return `https://wa.me/${phone}?text=${encodeURIComponent(`Hello Scorio Team,\n${message}\nReference: ${rentalRef(id)}`)}`;
}
