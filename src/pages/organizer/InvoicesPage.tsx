import {saveReportPdf,reportDate} from "../../shared/utils/reportPdf";
import { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { supabase } from "../../lib/supabaseClient";
import { useAuth } from "../../contexts/AuthContext";
import { AdminDataTable, type Column } from "../../features/admin/components/AdminDataTable";

interface Invoice {
  id: string; invoice_number: string; plan_name: string; amount_cents: number; discount_cents: number;
  gst_cents: number; total_cents: number; currency: string; status: string; issue_date: string; due_date: string | null;
}

function formatCurrency(cents: number, currency: string) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(cents / 100);
}

export default function InvoicesPage() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<Invoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from("invoices").select("*").order("issue_date", { ascending: false }).then(({ data, error: fetchError }) => {
      if (fetchError) setError(fetchError.message);
      else setRows((data ?? []) as Invoice[]);
      setIsLoading(false);
    });
  }, []);

  const [downloading,setDownloading]=useState<string|null>(null);
  const downloadInvoice = async (inv: Invoice) => {
    setDownloading(inv.id);
    const money=(cents:number)=>inv.currency+" "+(cents/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
    try{await saveReportPdf({title:"Invoice",brand:"Scorio",logoUrl:"/brand/scorio-app-icon-512.png",subtitle:"Invoice "+inv.invoice_number,filename:inv.invoice_number+".pdf",summary:[{label:"Invoice number",value:inv.invoice_number},{label:"Billing status",value:inv.status.replace(/_/g," ").toUpperCase()},{label:"Customer",value:profile?.full_name??"—"},{label:"Rental plan",value:inv.plan_name},{label:"Issued on",value:reportDate(inv.issue_date)},{label:"Due on",value:reportDate(inv.due_date)},{label:"Invoice total",value:money(inv.total_cents)}],sections:[{heading:"Billing breakdown",headers:["Description","Amount ("+inv.currency+")"],rows:[["Plan amount",money(inv.amount_cents)],["Discount",money(-inv.discount_cents)],["GST",money(inv.gst_cents)],["Total",money(inv.total_cents)]],numericColumns:[1]}],note:"Generated from the recorded invoice. Refer to the billing status above for payment confirmation."});}catch(e){setError(e instanceof Error?e.message:"Could not generate invoice");}finally{setDownloading(null);}
  };

  const columns: Column<Invoice>[] = [
    { header: "Invoice #", render: (i) => <span className="font-mono text-xs">{i.invoice_number}</span> },
    { header: "Plan", render: (i) => i.plan_name },
    { header: "Date", render: (i) => new Date(i.issue_date).toLocaleDateString() },
    { header: "Total", render: (i) => formatCurrency(i.total_cents, i.currency) },
    { header: "Status", render: (i) => <span className="capitalize">{i.status}</span> },
    { header: "Download", render: (i) => <button disabled={downloading!==null} onClick={() => downloadInvoice(i)} className="flex items-center gap-1 text-[var(--color-primary-ink)] hover:underline"><Download size={13} /> {downloading===i.id?"Preparing…":"PDF"}</button> },
  ];

  return (
    <>
      <title>Invoices · Scorio</title>
      <AdminDataTable title="Invoices" description="Billing history for your account, with GST breakdown." columns={columns} rows={rows} isLoading={isLoading} error={error} search="" onSearchChange={() => {}} page={1} totalPages={1} onPageChange={() => {}} emptyLabel="No invoices yet" />
    </>
  );
}
