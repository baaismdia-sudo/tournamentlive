import assert from "node:assert/strict";
import {availableRentalSlug,normalizeRentalSlug,isRentalSlugConflict} from "../src/features/admin/rentalPlanSlug";
assert.equal(normalizeRentalSlug(" Custom  Plan! "),"custom-plan");
assert.equal(availableRentalSlug("1-Day",["1-day","1-day-2"]),"1-day-3");
assert.equal(availableRentalSlug("custom",["Custom "]),"custom-2");
assert.equal(availableRentalSlug("പ്ലാൻ",["plan"]),"plan-2");
assert.equal(isRentalSlugConflict({code:"23505",message:'duplicate key value violates unique constraint "rental_plans_slug_key"'}),true);
assert.equal(isRentalSlugConflict({code:"23505",message:"other constraint"}),false);
console.log("Rental slug checks passed");
