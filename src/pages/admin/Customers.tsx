import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest } from "@/context/AuthContext";
import { getAdminOrders, type Order } from "@/lib/orders";
import { formatDate, formatNaira } from "@/lib/utils";

interface CustomerRow {
  id: string;
  name: string;
  email: string;
  joined: string;
  isReferralPartner: boolean;
  referralCode?: string;
  commissionPercent: number;
  signupCashback: number;
}

export default function AdminCustomers() {
  const [rows, setRows] = useState<CustomerRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [selected, setSelected] = useState<CustomerRow | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [commissionPercent, setCommissionPercent] = useState("");
  const [signupCashback, setSignupCashback] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    apiRequest<{
      customers: (Omit<CustomerRow, "joined"> & { createdAt: string })[];
    }>("/api/admin/customers")
      .then(({ customers }) =>
        setRows(customers.map((u) => ({ ...u, joined: u.createdAt }))),
      )
      .catch((cause: Error) => setError(cause.message));
  }, []);

  function editReferral(customer: CustomerRow) {
    setSelected(customer);
    setEnabled(customer.isReferralPartner);
    setCommissionPercent(String(customer.commissionPercent || 0));
    setSignupCashback(String(customer.signupCashback || 0));
  }

  async function saveReferral(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const { partner, emailSent } = await apiRequest<{
        partner: {
          id: string;
          isReferralPartner?: boolean;
          enabled: boolean;
          referralCode?: string;
          commissionPercent: number;
          signupCashback: number;
        };
        emailSent: boolean;
      }>(`/api/admin/customers/${selected.id}/referral`, {
        method: "PATCH",
        body: JSON.stringify({
          enabled,
          commissionPercent: Number(commissionPercent),
          signupCashback: Number(signupCashback),
        }),
      });
      setRows((current) =>
        current.map((row) =>
          row.id === selected.id
            ? {
                ...row,
                isReferralPartner: partner.enabled,
                referralCode: partner.referralCode,
                commissionPercent: partner.commissionPercent,
                signupCashback: partner.signupCashback,
              }
            : row,
        ),
      );
      toast.success(
        enabled
          ? "Referral partner settings saved"
          : "Referral partner disabled",
      );
      if (enabled && !emailSent)
        toast.error("We could not send the details email", {
          description:
            "The settings were saved. Check the email service configuration and try updating the settings again.",
        });
      setSelected(null);
    } catch (cause) {
      toast.error("Could not save referral settings", {
        description:
          cause instanceof Error ? cause.message : "Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }
  useEffect(() => {
    getAdminOrders()
      .then(setOrders)
      .catch((cause: Error) => setError(cause.message));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[22px] xl:text-[30px] md:text-[26px] font-extrabold tracking-[-0.04em]">
          Customers
        </h1>
        <p className="mt-1 text-muted-foreground">{rows.length} customers.</p>
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Card className="overflow-hidden">
        {/* Mobile: stacked cards */}
        <div className="divide-y md:hidden">
          {rows.length === 0 && (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              {error
                ? "Could not load customers."
                : "No registered customers yet."}
            </p>
          )}
          {rows.map((c) => {
            const mine = orders.filter(
              (o) =>
                o.email.toLowerCase() === c.email.toLowerCase() &&
                o.status !== "Cancelled",
            );
            const spent = mine
              .filter((o) => o.paymentStatus === "paid")
              .reduce((s, o) => s + o.total, 0);
            return (
              <div key={c.email} className="space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-black/[0.06] text-sm font-bold text-foreground">
                    {c.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{c.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {c.email}
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-3 gap-3 rounded-lg bg-black/[0.03] p-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">Joined</dt>
                    <dd className="mt-0.5 font-medium">
                      {formatDate(c.joined)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Orders</dt>
                    <dd className="mt-0.5 font-medium">{mine.length}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted-foreground">Spent</dt>
                    <dd className="mt-0.5 font-semibold">
                      {formatNaira(spent)}
                    </dd>
                  </div>
                </dl>

                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate text-xs text-muted-foreground">
                    {c.isReferralPartner
                      ? `${c.commissionPercent}% · ${c.referralCode}`
                      : "Customer"}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => editReferral(c)}
                  >
                    {c.isReferralPartner ? "Manage" : "Upgrade"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop: table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[54rem] text-left text-sm">
            <thead className="border-b text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-5 py-3 font-semibold">Customer</th>
                <th className="px-5 py-3 font-semibold">Joined</th>
                <th className="px-5 py-3 font-semibold">Orders</th>
                <th className="px-5 py-3 font-semibold">Spent</th>
                <th className="px-5 py-3 font-semibold">Referral</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-muted-foreground"
                  >
                    {error
                      ? "Could not load customers."
                      : "No registered customers yet."}
                  </td>
                </tr>
              )}
              {rows.map((c) => {
                const mine = orders.filter(
                  (o) =>
                    o.email.toLowerCase() === c.email.toLowerCase() &&
                    o.status !== "Cancelled",
                );
                return (
                  <tr key={c.email} className="hover:bg-black/[0.02]">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid size-9 place-items-center rounded-full bg-black/[0.06] text-sm font-bold text-foreground">
                          {c.name.charAt(0).toUpperCase()}
                        </span>
                        <div>
                          <p className="font-semibold">{c.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {c.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">
                      {formatDate(c.joined)}
                    </td>
                    <td className="px-5 py-3">{mine.length}</td>
                    <td className="px-5 py-3 font-semibold">
                      {formatNaira(
                        mine
                          .filter((o) => o.paymentStatus === "paid")
                          .reduce((s, o) => s + o.total, 0),
                      )}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">
                          {c.isReferralPartner
                            ? `${c.commissionPercent}% · ${c.referralCode}`
                            : "Customer"}
                        </span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => editReferral(c)}
                        >
                          {c.isReferralPartner ? "Manage" : "Upgrade"}
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Dialog
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent>
          <DialogTitle>
            {selected?.isReferralPartner
              ? "Referral partner settings"
              : "Upgrade customer to referral partner"}
          </DialogTitle>
          <DialogDescription>
            Set the commission on each paid order and the one-time cashback new
            customers receive at signup.
          </DialogDescription>
          {selected && (
            <form className="mt-6 space-y-4" onSubmit={saveReferral}>
              <p className="rounded-xl bg-muted/60 p-3 text-sm font-semibold">
                {selected.name} · {selected.email}
              </p>
              <label className="flex items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(event) => setEnabled(event.target.checked)}
                  className="size-4 accent-primary"
                />
                Referral partner is active
              </label>
              <div className="space-y-2">
                <Label htmlFor="referral-percent">
                  Commission per paid order (%)
                </Label>
                <Input
                  id="referral-percent"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  required
                  value={commissionPercent}
                  onChange={(event) => setCommissionPercent(event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="referral-cashback">Signup cashback (₦)</Label>
                <Input
                  id="referral-cashback"
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={signupCashback}
                  onChange={(event) => setSignupCashback(event.target.value)}
                />
              </div>
              {selected.referralCode && (
                <p className="text-sm text-muted-foreground">
                  Referral link: {window.location.origin}/
                  {selected.referralCode}/register
                </p>
              )}
              <Button type="submit" className="w-full" disabled={saving}>
                {saving ? "Saving…" : "Save referral settings"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
