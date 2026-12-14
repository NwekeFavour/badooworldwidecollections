import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiRequest } from "@/context/AuthContext";
import { formatDate, formatNaira } from "@/lib/utils";

interface Partner {
  id: string;
  name: string;
  email: string;
  referralCode: string;
  commissionPercent: number;
  signupCashback: number;
  createdAt: string;
}

interface Commission {
  id: string;
  partnerId: string;
  referredCustomerId: string;
  orderNumber: string;
  orderTotal: number;
  paymentStatus: string;
  orderStatus: string;
  partner: string;
  referredCustomer: string;
  commissionPercent: number;
  commissionBase: number;
  commissionAmount: number;
  status: "pending" | "settled" | "void" | "reversed" | "awaiting_payment" | "not_earned";
  settlementCashAmount: number;
  settlementOffsetAmount: number;
  createdAt: string;
  settledAt: string | null;
}

interface Adjustment { id: string; partnerId: string; orderId: string; amount: number; appliedAmount: number; status: "pending" | "applied"; createdAt: string }
interface Settlement { id: string; partnerId: string; partner: string; admin: string; commissionIds: string[]; grossAmount: number; offsetAmount: number; amountPaid: number; payoutReference: string | null; createdAt: string }

export default function AdminReferrals() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [payoutReference, setPayoutReference] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [partnerFilter, setPartnerFilter] = useState("all");
  const [customerFilter, setCustomerFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [settling, setSettling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const result = await apiRequest<{
        partners: Partner[];
        commissions: Commission[];
        adjustments: Adjustment[];
        settlements: Settlement[];
      }>("/api/admin/referrals");
      setPartners(result.partners);
      setCommissions(result.commissions);
      setAdjustments(result.adjustments);
      setSettlements(result.settlements);
      setSelected([]);
      setPayoutReference("");
      setAmountPaid("");
      setError(null);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not load referral records.",
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const pending = commissions.filter(
    (entry) => entry.status === "pending" && entry.paymentStatus === "paid",
  );
  const filteredCommissions = commissions.filter(
    (entry) =>
      (partnerFilter === "all" || entry.partnerId === partnerFilter) &&
      (customerFilter === "all" || entry.referredCustomerId === customerFilter),
  );
  const filteredPending = filteredCommissions.filter(
    (entry) => entry.status === "pending" && entry.paymentStatus === "paid",
  );
  const selectedPending = pending.filter((entry) => selected.includes(entry.id));
  const selectedPartners = [...new Set(selectedPending.map((entry) => entry.partnerId))];
  const selectedGross = selectedPending.reduce((sum, entry) => sum + entry.commissionAmount, 0);
  const selectedPartner = selectedPartners.length === 1 ? selectedPartners[0] : null;
  const outstandingOffset = selectedPartner
    ? adjustments.filter((entry) => entry.partnerId === selectedPartner && entry.status === "pending")
        .reduce((sum, entry) => sum + entry.amount - entry.appliedAmount, 0)
    : 0;
  const expectedCash = Math.max(0, selectedGross - Math.min(selectedGross, outstandingOffset));
  const pendingTotal = useMemo(
    () => pending.reduce((sum, entry) => sum + entry.commissionAmount, 0),
    [pending],
  );
  const settledTotal = settlements.reduce((sum, entry) => sum + entry.amountPaid, 0);
  const outstandingAdjustments = adjustments
    .filter((entry) => entry.status === "pending")
    .reduce((sum, entry) => sum + entry.amount - entry.appliedAmount, 0);

  async function markSettled() {
    if (!selected.length || !selectedPartner) return;
    const parsedAmount = Number(amountPaid);
    if (!Number.isSafeInteger(parsedAmount) || parsedAmount !== expectedCash || (expectedCash > 0 && !payoutReference.trim())) {
      toast.error("Check the settlement details", { description: `Enter ${formatNaira(expectedCash)} as the amount paid${expectedCash > 0 ? " and provide the payment reference" : ""}.` });
      return;
    }
    setSettling(true);
    try {
      const result = await apiRequest<{ settledCount: number; grossAmount: number; offsetAmount: number; amountPaid: number }>(
        "/api/admin/referrals/settle",
        {
          method: "POST",
          body: JSON.stringify({ commissionIds: selected, amountPaid: parsedAmount, payoutReference }),
        },
      );
      toast.success(`${result.settledCount} commissions recorded · ${formatNaira(result.amountPaid)} paid · ${formatNaira(result.offsetAmount)} offset`);
      await load();
    } catch (cause) {
      toast.error("Could not update settlements", {
        description:
          cause instanceof Error ? cause.message : "Please try again.",
      });
    } finally {
      setSettling(false);
    }
  }

  function toggle(id: string) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  }

  function changePartnerFilter(value: string) {
    setPartnerFilter(value);
    setCustomerFilter("all");
    setSelected([]);
  }

  function changeCustomerFilter(value: string) {
    setCustomerFilter(value);
    setSelected([]);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-[22px] font-extrabold tracking-[-0.04em] md:text-[26px] xl:text-[30px]">
          Referrals
        </h1>
        <p className="mt-1 text-muted-foreground">
          Track every referred order. Commissions become payable after payment
          succeeds; record manual settlements here.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Referral partners</p>
          <p className="mt-2 text-3xl font-extrabold">{partners.length}</p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Awaiting settlement</p>
          <p className="mt-2 text-2xl font-extrabold">
            {formatNaira(pendingTotal)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {pending.length} paid orders
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Marked settled</p>
          <p className="mt-2 text-2xl font-extrabold">
            {formatNaira(settledTotal)}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-sm text-muted-foreground">Refund offsets remaining</p>
          <p className="mt-2 text-2xl font-extrabold">{formatNaira(outstandingAdjustments)}</p>
        </Card>
      </div>

      <Card className="p-5 sm:p-6">
        <h2 className="font-sans text-lg font-bold tracking-normal">
          Referral partners
        </h2>
        {!partners.length ? (
          <p className="mt-4 text-sm text-muted-foreground">
            Upgrade customers to referral partners from the Customers page.
          </p>
        ) : (
          <div className="mt-3 divide-y">
            {partners.map((partner) => (
              <div
                key={partner.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <span>
                  <strong>{partner.name}</strong>
                  <span className="ml-2 text-muted-foreground">
                    {partner.email}
                  </span>
                </span>
                <span className="text-right text-muted-foreground">
                  {partner.commissionPercent}% commission ·{" "}
                  {formatNaira(partner.signupCashback)} signup cashback · /
                  {partner.referralCode}/register
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
          <div>
            <h2 className="font-sans text-lg font-bold tracking-normal">
              Referred orders
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Commission is based on merchandise after cashback, excluding
              delivery.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelected(filteredPending.map((entry) => entry.id))}
              disabled={!filteredPending.length || settling}
            >
              Select all payable ({filteredPending.length})
            </Button>
            <Button onClick={markSettled} disabled={!selected.length || !selectedPartner || Number(amountPaid) !== expectedCash || (expectedCash > 0 && !payoutReference.trim()) || settling}>
            {settling
              ? "Saving…"
              : selected.length
                ? `Mark ${selected.length} as settled`
                : "Mark as settled"}
            </Button>
          </div>
        </div>

        {selected.length > 0 && <div className="grid gap-3 border-b bg-muted/30 p-5 sm:grid-cols-2">
          {selectedPartner ? <p className="text-sm text-muted-foreground sm:col-span-2">
            Selected commissions total {formatNaira(selectedGross)}. Refund offsets: {formatNaira(Math.min(selectedGross, outstandingOffset))}. Record the actual transfer amount of {formatNaira(expectedCash)}.
          </p> : <p role="alert" className="text-sm text-destructive sm:col-span-2">Select commissions for one referral partner at a time. Use the partner filter before selecting orders.</p>}
          <div className="space-y-1"><Label htmlFor="referral-amount-paid">Amount actually paid (₦)</Label><Input id="referral-amount-paid" type="number" min="0" step="1" value={amountPaid} onChange={(event) => setAmountPaid(event.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="referral-payout-reference">Transfer reference</Label><Input id="referral-payout-reference" value={payoutReference} onChange={(event) => setPayoutReference(event.target.value)} placeholder={expectedCash === 0 ? "No transfer needed after offsets" : "Bank transfer reference"} /></div>
        </div>}

        <div className="grid gap-3 border-b p-5 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-medium">
            Referral partner
            <select value={partnerFilter} onChange={(event) => changePartnerFilter(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal">
              <option value="all">All referral partners</option>
              {[...new Map(commissions.map((entry) => [entry.partnerId, entry.partner])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            Referred customer
            <select value={customerFilter} onChange={(event) => changeCustomerFilter(event.target.value)} className="h-10 w-full rounded-lg border bg-background px-3 font-normal">
              <option value="all">All referred customers</option>
              {[...new Map(commissions.filter((entry) => partnerFilter === "all" || entry.partnerId === partnerFilter).map((entry) => [entry.referredCustomerId, entry.referredCustomer])).entries()].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div>

        {/* Mobile: stacked cards */}
        <div className="md:hidden">
          {loading && (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              Loading referral orders…
            </p>
          )}
          {!loading && !filteredCommissions.length && (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">
              No referred orders match these filters.
            </p>
          )}
          {filteredPending.length > 0 && (
            <label className="flex items-center gap-3 border-b px-4 py-3 text-sm font-medium">
              <input
                type="checkbox"
                aria-label="Select all payable commissions in filtered results"
                checked={filteredPending.every((row) => selected.includes(row.id))}
                onChange={(event) =>
                  setSelected(
                    event.target.checked ? filteredPending.map((row) => row.id) : [],
                  )
                }
              />
              Select all payable orders in these results
            </label>
          )}
          <div className="divide-y">
            {filteredCommissions.map((entry) => {
              const statusLabel =
                entry.status === "pending"
                  ? "Awaiting settlement"
                  : entry.status === "settled"
                    ? "Settled"
                    : entry.status === "void"
                      ? "Voided"
                    : entry.status === "reversed"
                      ? "Reversed after refund"
                      : entry.paymentStatus === "pending"
                        ? "Awaiting payment"
                        : "No commission";
              return (
                <div key={entry.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      {entry.status === "pending" &&
                      entry.paymentStatus === "paid" ? (
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={selected.includes(entry.id)}
                          onChange={() => toggle(entry.id)}
                          aria-label={`Select ${entry.orderNumber}`}
                        />
                      ) : (
                        <span className="w-[13px] shrink-0" aria-hidden />
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-bold">
                          {entry.orderNumber}
                        </p>
                        <p className="text-xs capitalize text-muted-foreground">
                          {entry.orderStatus} · {formatDate(entry.createdAt)}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-muted px-3 py-1 text-xs font-semibold capitalize">
                      {statusLabel}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-3 rounded-lg bg-black/[0.03] p-3 text-sm">
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">Partner</dt>
                      <dd className="mt-0.5 truncate font-medium">
                        {entry.partner}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-xs text-muted-foreground">
                        Referred customer
                      </dt>
                      <dd className="mt-0.5 truncate font-medium">
                        {entry.referredCustomer}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Commission basis
                      </dt>
                      <dd className="mt-0.5 font-medium">
                        {formatNaira(entry.commissionBase)} ×{" "}
                        {entry.commissionPercent}%
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        Commission
                      </dt>
                      <dd className="mt-0.5 font-bold">
                        {formatNaira(entry.commissionAmount)}
                      </dd>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        </div>

        {/* Desktop: table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[62rem] text-left text-sm">
            <thead className="border-b text-xs font-semibold text-muted-foreground">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label="Select all payable commissions in filtered results"
                    checked={
                      filteredPending.length > 0 &&
                      filteredPending.every((row) => selected.includes(row.id))
                    }
                    onChange={(event) =>
                      setSelected(
                        event.target.checked
                          ? filteredPending.map((row) => row.id)
                          : [],
                      )
                    }
                  />
                </th>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Partner</th>
                <th className="px-4 py-3">Referred customer</th>
                <th className="px-4 py-3">Commission basis</th>
                <th className="px-4 py-3">Commission</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    Loading referral orders…
                  </td>
                </tr>
              )}
              {!loading && !filteredCommissions.length && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-muted-foreground"
                  >
                    No referred orders match these filters.
                  </td>
                </tr>
              )}
              {filteredCommissions.map((entry) => (
                <tr key={entry.id} className="hover:bg-black/[0.02]">
                  <td className="px-4 py-3">
                    {entry.status === "pending" &&
                      entry.paymentStatus === "paid" && (
                        <input
                          type="checkbox"
                          checked={selected.includes(entry.id)}
                          onChange={() => toggle(entry.id)}
                          aria-label={`Select ${entry.orderNumber}`}
                        />
                      )}
                  </td>
                  <td className="px-4 py-3">
                    <strong>{entry.orderNumber}</strong>
                    <span className="block text-xs capitalize text-muted-foreground">
                      {entry.orderStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3">{entry.partner}</td>
                  <td className="px-4 py-3">{entry.referredCustomer}</td>
                  <td className="px-4 py-3">
                    {formatNaira(entry.commissionBase)} ×{" "}
                    {entry.commissionPercent}%
                  </td>
                  <td className="px-4 py-3 font-bold">
                    {formatNaira(entry.commissionAmount)}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-muted px-3 py-1 text-xs font-semibold capitalize">
                      {entry.status === "pending"
                        ? "Awaiting settlement"
                        : entry.status === "settled"
                          ? "Settled"
                          : entry.status === "void"
                            ? "Voided"
                            : entry.status === "reversed"
                              ? "Reversed after refund"
                            : entry.paymentStatus === "pending"
                              ? "Awaiting payment"
                              : "No commission"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {formatDate(entry.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card className="p-5 sm:p-6">
        <h2 className="font-sans text-lg font-bold tracking-normal">Settlement history</h2>
        {!settlements.length ? <p className="mt-3 text-sm text-muted-foreground">Recorded referral payments will appear here.</p> : (
          <div className="mt-3 divide-y">
            {settlements.map((settlement) => <div key={settlement.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm">
              <div><strong>{settlement.partner}</strong><p className="text-xs text-muted-foreground">Recorded by {settlement.admin} · {formatDate(settlement.createdAt)}{settlement.payoutReference ? ` · Ref: ${settlement.payoutReference}` : ""}</p></div>
              <div className="text-right"><strong>{formatNaira(settlement.amountPaid)} paid</strong><p className="text-xs text-muted-foreground">{formatNaira(settlement.grossAmount)} commission · {formatNaira(settlement.offsetAmount)} refund offset</p></div>
            </div>)}
          </div>
        )}
      </Card>
    </div>
  );
}
