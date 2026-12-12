"use client";

import React from "react";
import { Document, Page, Text, View, StyleSheet, pdf } from "@react-pdf/renderer";
import type { Order, Organization } from "@/types/oms";
import { formatLKR, formatSLDate } from "@/lib/format";

export type OMSDocType = "invoice" | "sales-order" | "receipt" | "waybill";

const styles = StyleSheet.create({
  page: {
    padding: 32,
    fontSize: 10,
    fontFamily: "Helvetica",
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    paddingBottom: 14,
    marginBottom: 16,
  },
  brandTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#0F172A",
  },
  docBadge: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#2563EB",
    textTransform: "uppercase",
    textAlign: "right",
  },
  muted: {
    fontSize: 8.5,
    color: "#64748B",
    marginTop: 2,
  },
  twoCol: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
    gap: 16,
  },
  box: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    padding: 10,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  boxLabel: {
    fontSize: 8,
    color: "#94A3B8",
    textTransform: "uppercase",
    marginBottom: 4,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: "#0F172A",
    color: "#FFFFFF",
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 4,
    fontSize: 8.5,
    fontWeight: "bold",
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  totalsWrap: {
    marginTop: 14,
    marginLeft: "auto",
    width: 220,
    padding: 10,
    backgroundColor: "#F8FAFC",
    borderRadius: 6,
  },
  totalLine: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  grandTotal: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: "#DDD6CA",
    paddingTop: 6,
    marginTop: 4,
    fontSize: 12,
    fontWeight: "bold",
  },
  footer: {
    marginTop: 28,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    fontSize: 8.5,
    color: "#64748B",
    textAlign: "center",
  },
  // 4x6 Thermal Waybill styles (288pt x 432pt)
  waybillPage: {
    padding: 14,
    fontSize: 9,
    fontFamily: "Helvetica",
    color: "#111111",
  },
  waybillBox: {
    borderWidth: 1.5,
    borderColor: "#111111",
    borderRadius: 4,
    padding: 10,
    height: "100%",
    justifyContent: "space-between",
  },
  codBanner: {
    backgroundColor: "#111111",
    color: "#FFFFFF",
    padding: 8,
    borderRadius: 4,
    textAlign: "center",
    marginVertical: 8,
  },
  barcodeStrip: {
    borderWidth: 1,
    borderColor: "#111111",
    paddingVertical: 8,
    paddingHorizontal: 6,
    alignItems: "center",
    marginVertical: 6,
  },
});

export function OrderPDFDocument({
  order,
  org,
  docType,
}: {
  order: Order;
  org: Organization;
  docType: OMSDocType;
}) {
  if (docType === "waybill") {
    const codDue = order.paymentStatus === "Paid" ? 0 : Math.max(0, order.total - order.paidAmount);
    return (
      <Document>
        <Page size={[288, 432]} style={styles.waybillPage}>
          <View style={styles.waybillBox}>
            <View>
              <View style={{ flexDirection: "row", justifyContent: "space-between", borderBottomWidth: 1, paddingBottom: 6 }}>
                <View>
                  <Text style={{ fontSize: 13, fontWeight: "bold" }}>{org.name}</Text>
                  <Text style={{ fontSize: 7.5, color: "#444" }}>{org.phone}</Text>
                </View>
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={{ fontSize: 11, fontWeight: "bold" }}>{order.courierPartner || "COURIER"}</Text>
                  <Text style={{ fontSize: 8 }}>ORDER #{order.orderNumber}</Text>
                </View>
              </View>

              <View style={styles.barcodeStrip}>
                <Text style={{ fontSize: 14, fontWeight: "bold", letterSpacing: 3 }}>
                  |||| || |||| | ||| |||| ||
                </Text>
                <Text style={{ fontSize: 10, fontWeight: "bold", marginTop: 3 }}>
                  TRACKING: {order.trackingNo || `VL-${order.orderNumber}`}
                </Text>
              </View>

              <View style={styles.codBanner}>
                <Text style={{ fontSize: 8, letterSpacing: 1 }}>
                  {codDue > 0 ? "CASH ON DELIVERY (COD)" : "PREPAID — DO NOT COLLECT CASH"}
                </Text>
                <Text style={{ fontSize: 16, fontWeight: "bold", marginTop: 2 }}>
                  {formatLKR(codDue)}
                </Text>
              </View>

              <View style={{ marginTop: 6, borderBottomWidth: 1, paddingBottom: 8 }}>
                <Text style={{ fontSize: 7.5, color: "#555" }}>DELIVER TO (RECIPIENT):</Text>
                <Text style={{ fontSize: 12, fontWeight: "bold", marginTop: 2 }}>{order.customerName}</Text>
                <Text style={{ fontSize: 10, fontWeight: "bold", marginTop: 2 }}>{order.customerPhone}</Text>
                <Text style={{ fontSize: 9, marginTop: 3 }}>{order.deliveryAddress}</Text>
                <Text style={{ fontSize: 10, fontWeight: "bold", marginTop: 3 }}>
                  {order.city.toUpperCase()} / {order.district.toUpperCase()}
                </Text>
              </View>

              <View style={{ marginTop: 8 }}>
                <Text style={{ fontSize: 7.5, color: "#555", marginBottom: 3 }}>
                  CONTENTS ({order.items.reduce((s, i) => s + i.quantity, 0)} ITEMS):
                </Text>
                {order.items.map((item) => (
                  <Text key={item.id} style={{ fontSize: 8.5, marginBottom: 2 }}>
                    • {item.quantity}x {item.productName} ({item.variantName})
                  </Text>
                ))}
              </View>
            </View>

            <View style={{ borderTopWidth: 1, paddingTop: 6, flexDirection: "row", justifyContent: "space-between" }}>
              <View style={{ maxWidth: "65%" }}>
                <Text style={{ fontSize: 7, color: "#555" }}>IF UNDELIVERED RETURN TO:</Text>
                <Text style={{ fontSize: 7.5 }}>{org.name}, {org.address}</Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={{ fontSize: 7, color: "#555" }}>DATE</Text>
                <Text style={{ fontSize: 8, fontWeight: "bold" }}>{formatSLDate(order.orderDate)}</Text>
              </View>
            </View>
          </View>
        </Page>
      </Document>
    );
  }

  const labelMap: Record<Exclude<OMSDocType, "waybill">, string> = {
    invoice: "Tax Invoice",
    "sales-order": "Sales Order",
    receipt: "Payment Receipt",
  };

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brandTitle}>{org.name}</Text>
            <Text style={styles.muted}>{org.address}, {org.city}</Text>
            <Text style={styles.muted}>BR: {org.brNumber} • Tel: {org.phone} • {org.email}</Text>
          </View>
          <View>
            <Text style={styles.docBadge}>{labelMap[docType]}</Text>
            <Text style={[styles.muted, { textAlign: "right" }]}>Order #{order.orderNumber}</Text>
            <Text style={[styles.muted, { textAlign: "right" }]}>Date: {formatSLDate(order.orderDate)}</Text>
            <Text style={[styles.muted, { textAlign: "right" }]}>Delivery: {formatSLDate(order.deliveryDate)}</Text>
          </View>
        </View>

        <View style={styles.twoCol}>
          <View style={styles.box}>
            <Text style={styles.boxLabel}>Bill / Ship To</Text>
            <Text style={{ fontWeight: "bold", fontSize: 11 }}>{order.customerName}</Text>
            <Text style={styles.muted}>{order.customerPhone}</Text>
            <Text style={styles.muted}>{order.deliveryAddress}</Text>
            <Text style={styles.muted}>{order.city}, {order.district}</Text>
          </View>
          <View style={styles.box}>
            <Text style={styles.boxLabel}>Fulfillment & Payment</Text>
            <Text>Payment: {order.paymentMethod} ({order.paymentStatus})</Text>
            <Text style={styles.muted}>Courier: {order.courierPartner || "Pending"}</Text>
            <Text style={styles.muted}>Tracking #: {order.trackingNo || "Not Assigned"}</Text>
            <Text style={styles.muted}>Channel: {order.source} • Handler: {order.handler}</Text>
          </View>
        </View>

        <View style={styles.tableHeader}>
          <Text style={{ flex: 3 }}>ITEM DESCRIPTION</Text>
          <Text style={{ flex: 1 }}>SKU</Text>
          <Text style={{ flex: 0.7, textAlign: "right" }}>QTY</Text>
          <Text style={{ flex: 1.2, textAlign: "right" }}>UNIT PRICE</Text>
          <Text style={{ flex: 1.2, textAlign: "right" }}>LINE TOTAL</Text>
        </View>

        {order.items.map((item) => (
          <View key={item.id} style={styles.tableRow}>
            <View style={{ flex: 3 }}>
              <Text style={{ fontWeight: "bold" }}>{item.productName}</Text>
              <Text style={styles.muted}>{item.variantName}</Text>
            </View>
            <Text style={{ flex: 1, color: "#64748B" }}>{item.sku}</Text>
            <Text style={{ flex: 0.7, textAlign: "right" }}>{item.quantity}</Text>
            <Text style={{ flex: 1.2, textAlign: "right" }}>{formatLKR(item.unitPrice)}</Text>
            <Text style={{ flex: 1.2, textAlign: "right", fontWeight: "bold" }}>{formatLKR(item.total)}</Text>
          </View>
        ))}

        <View style={styles.totalsWrap}>
          <View style={styles.totalLine}>
            <Text style={styles.muted}>Subtotal</Text>
            <Text>{formatLKR(order.subtotal)}</Text>
          </View>
          <View style={styles.totalLine}>
            <Text style={styles.muted}>Delivery Fee</Text>
            <Text>{formatLKR(order.deliveryFee)}</Text>
          </View>
          {order.discount > 0 && (
            <View style={styles.totalLine}>
              <Text style={styles.muted}>Discount</Text>
              <Text>-{formatLKR(order.discount)}</Text>
            </View>
          )}
          <View style={styles.grandTotal}>
            <Text>TOTAL (LKR)</Text>
            <Text>{formatLKR(order.total)}</Text>
          </View>
          {docType === "receipt" && (
            <View style={[styles.totalLine, { marginTop: 6 }]}>
              <Text style={{ color: "#10B981", fontWeight: "bold" }}>Amount Paid</Text>
              <Text style={{ color: "#10B981", fontWeight: "bold" }}>{formatLKR(order.paidAmount)}</Text>
            </View>
          )}
        </View>

        <View style={styles.footer}>
          <Text>{org.receiptFooter}</Text>
          <Text style={{ marginTop: 4 }}>Generated by Velo OMS • Asia/Colombo (SLST)</Text>
        </View>
      </Page>
    </Document>
  );
}

export function PackingListPDFDocument({ orders, org }: { orders: Order[]; org: Organization }) {
  const aggregated = new Map<string, { sku: string; name: string; variant: string; totalQty: number; orderNums: string[] }>();
  for (const o of orders) {
    for (const item of o.items) {
      const cur = aggregated.get(item.sku) || {
        sku: item.sku,
        name: item.productName,
        variant: item.variantName,
        totalQty: 0,
        orderNums: [],
      };
      cur.totalQty += item.quantity;
      if (!cur.orderNums.includes(`#${o.orderNumber}`)) cur.orderNums.push(`#${o.orderNumber}`);
      aggregated.set(item.sku, cur);
    }
  }
  const pickList = Array.from(aggregated.values());

  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brandTitle}>{org.name} — Warehouse Packing List</Text>
            <Text style={styles.muted}>Consolidated Picking Summary • {orders.length} Orders Included</Text>
          </View>
          <View>
            <Text style={styles.docBadge}>PICK & PACK</Text>
            <Text style={[styles.muted, { textAlign: "right" }]}>Printed: {formatSLDate(new Date())}</Text>
          </View>
        </View>

        <View style={styles.tableHeader}>
          <Text style={{ flex: 1 }}>SKU</Text>
          <Text style={{ flex: 2.5 }}>PRODUCT & VARIANT</Text>
          <Text style={{ flex: 0.8, textAlign: "right" }}>PICK QTY</Text>
          <Text style={{ flex: 2, textAlign: "right" }}>ORDERS</Text>
        </View>

        {pickList.map((row) => (
          <View key={row.sku} style={styles.tableRow}>
            <Text style={{ flex: 1, fontWeight: "bold" }}>{row.sku}</Text>
            <View style={{ flex: 2.5 }}>
              <Text>{row.name}</Text>
              <Text style={styles.muted}>{row.variant}</Text>
            </View>
            <Text style={{ flex: 0.8, textAlign: "right", fontWeight: "bold", fontSize: 12 }}>{row.totalQty}</Text>
            <Text style={{ flex: 2, textAlign: "right", color: "#64748B" }}>{row.orderNums.join(", ")}</Text>
          </View>
        ))}

        <View style={styles.footer}>
          <Text>Velo OMS Warehouse Dispatch • Verify SKU & Batch Number before sealing courier parcel.</Text>
        </View>
      </Page>
    </Document>
  );
}

export async function openOrderPDF(order: Order, org: Organization, docType: OMSDocType) {
  const blob = await pdf(<OrderPDFDocument order={order} org={org} docType={docType} />).toBlob();
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function downloadPackingListPDF(orders: Order[], org: Organization) {
  const blob = await pdf(<PackingListPDFDocument orders={orders} org={org} />).toBlob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Velo-OMS-Packing-List-${new Date().toISOString().slice(0, 10)}.pdf`;
  a.click();
}
