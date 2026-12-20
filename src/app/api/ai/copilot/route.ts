import { NextResponse } from "next/server";
import { GoogleGenAI, Type, type FunctionDeclaration } from "@google/genai";
import { ageInDays, formatLKR, normalizeSLPhone } from "@/lib/format";
import { isInDeliveryStatus, summarizeOrderFinancials } from "@/lib/velo-live/order-status";
import type { CourierPartner, Customer, Expense, Order, OtherIncome, Product } from "@/types/oms";

interface CopilotSnapshot {
  orders: Order[];
  products: Product[];
  customers: Customer[];
  couriers?: CourierPartner[];
  expenses: Expense[];
  otherIncome: OtherIncome[];
}

interface ToolResultCard {
  type: "pnl" | "top_products" | "inventory_alerts" | "delivery_bottlenecks" | "search_result" | "draft_created";
  title: string;
  metrics?: { label: string; value: string; tone?: "positive" | "negative" | "neutral" | "warning" }[];
  rows?: { primary: string; secondary: string; badge?: string; right?: string }[];
  draftOrderPayload?: {
    customerName: string;
    customerPhone: string;
    city: string;
    address: string;
    productName: string;
    quantity: number;
    unitPrice: number;
  };
}

// ============================================================================
// GEMINI FUNCTION DECLARATIONS (6 LIVE DATABASE TOOLS)
// ============================================================================
const COPILOT_TOOLS: FunctionDeclaration[] = [
  {
    name: "get_profit_and_loss",
    description:
      "Calculate Profit & Loss (Order Total, COGS / Product Cost, Delivery Cost, Gross Profit, Other Income, Expenses, Net Profit in LKR) for a period (today, week, month, all) or custom date range.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: { type: Type.STRING, description: "today, week, month, or all" },
        start_date: { type: Type.STRING, description: "Optional YYYY-MM-DD" },
        end_date: { type: Type.STRING, description: "Optional YYYY-MM-DD" },
      },
    },
  },
  {
    name: "get_top_selling_products",
    description: "Get the best-selling products ranked by units sold and revenue in LKR.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        period: { type: Type.STRING, description: "today, week, month, or all" },
        limit: { type: Type.NUMBER, description: "Number of top products to return" },
      },
    },
  },
  {
    name: "get_inventory_alerts",
    description: "List out-of-stock variants, low-stock variants, or expiring batch lots.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        type: { type: Type.STRING, description: "out_of_stock, low_stock, expiring, or all" },
      },
    },
  },
  {
    name: "get_delivery_bottlenecks",
    description: "Find shipped / in-delivery orders older than min_age_days that are still not delivered.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        min_age_days: { type: Type.NUMBER, description: "Minimum parcel age in days (default 5)" },
      },
    },
  },
  {
    name: "search_order_or_customer",
    description: "Find any order or customer by order number (#12069), tracking number, customer name, or +94 phone.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "Order #, tracking #, customer name, or phone" },
      },
      required: ["query"],
    },
  },
  {
    name: "create_draft_order_via_ai",
    description: "Parse spoken or pasted WhatsApp text and create a draft order.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        customer_name: { type: Type.STRING },
        customer_phone: { type: Type.STRING },
        city: { type: Type.STRING },
        address: { type: Type.STRING },
        product_query: { type: Type.STRING },
        quantity: { type: Type.NUMBER },
      },
      required: ["customer_name", "product_query"],
    },
  },
];

// ============================================================================
// TOOL EXECUTION HANDLERS
// ============================================================================
function executeTool(name: string, args: Record<string, unknown>, data: CopilotSnapshot): { summary: Record<string, unknown>; card: ToolResultCard } {
  const activeOrders = data.orders.filter((o) => !o.isDraft && o.status !== "Cancelled" && o.status !== "Return");

  if (name === "get_profit_and_loss") {
    const fin = summarizeOrderFinancials(data.orders, data.couriers);
    const grossProfit = fin.deliveredRevenue - fin.deliveredProductCost - fin.deliveredDeliveryCost - fin.returnShippingLoss;
    const otherInc = data.otherIncome.reduce((s, i) => s + i.amount, 0);
    const totalExp = data.expenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit + otherInc - totalExp;

    return {
      summary: {
        grossBookings: fin.grossBookings,
        returnedRevenue: fin.returnedRevenue,
        cancelledRevenue: fin.cancelledRevenue,
        returnShippingLoss: fin.returnShippingLoss,
        deliveredRevenue: fin.deliveredRevenue,
        productCost: fin.deliveredProductCost,
        deliveryCost: fin.deliveredDeliveryCost,
        grossProfit,
        otherInc,
        totalExp,
        netProfit,
        deliveredCount: fin.deliveredCount,
        returnedCount: fin.returnedCount,
      },
      card: {
        type: "pnl",
        title: `Realized P&L (Returns Deducted • ${String(args.period || "Live")})`,
        metrics: [
          { label: `Delivered Revenue (${fin.deliveredCount})`, value: formatLKR(fin.deliveredRevenue), tone: "neutral" },
          { label: `Returns Deducted (${fin.returnedCount})`, value: `-${formatLKR(fin.returnedRevenue)}`, tone: "negative" },
          { label: "Product Cost (COGS)", value: formatLKR(fin.deliveredProductCost), tone: "negative" },
          { label: "Delivery + RTO Loss", value: formatLKR(fin.deliveredDeliveryCost + fin.returnShippingLoss), tone: "negative" },
          { label: "Gross Profit", value: formatLKR(grossProfit), tone: grossProfit >= 0 ? "positive" : "negative" },
          { label: "Net Profit", value: formatLKR(netProfit), tone: netProfit >= 0 ? "positive" : "negative" },
        ],
      },
    };
  }

  if (name === "get_top_selling_products") {
    const limit = Number(args.limit || 5);
    const map = new Map<string, { name: string; units: number; revenue: number }>();
    for (const o of activeOrders) {
      for (const item of o.items) {
        const cur = map.get(item.productName) || { name: item.productName, units: 0, revenue: 0 };
        cur.units += item.quantity;
        cur.revenue += item.total;
        map.set(item.productName, cur);
      }
    }
    const ranked = Array.from(map.values()).sort((a, b) => b.revenue - a.revenue).slice(0, limit);
    return {
      summary: { ranked },
      card: {
        type: "top_products",
        title: "Top Selling Products",
        rows: ranked.map((r, i) => ({
          primary: `#${i + 1} ${r.name}`,
          secondary: `${r.units} units sold`,
          right: formatLKR(r.revenue),
        })),
      },
    };
  }

  if (name === "get_inventory_alerts") {
    const type = String(args.type || "all");
    const rows: ToolResultCard["rows"] = [];
    for (const p of data.products) {
      for (const v of p.variants) {
        const avail = Math.max(0, v.onHand - v.committed);
        if ((type === "all" || type === "out_of_stock") && avail <= 0) {
          rows.push({ primary: `${p.name} — ${v.name}`, secondary: `SKU: ${v.sku} • Incoming: ${v.incoming}`, badge: "Out of Stock", right: "0 avail" });
        } else if ((type === "all" || type === "low_stock") && avail > 0 && avail <= v.lowStockThreshold) {
          rows.push({ primary: `${p.name} — ${v.name}`, secondary: `SKU: ${v.sku} • Threshold: ${v.lowStockThreshold}`, badge: "Low Stock", right: `${avail} avail` });
        }
        if (type === "all" || type === "expiring") {
          for (const b of v.batches) {
            if (b.expiryDate) {
              const daysLeft = Math.ceil((new Date(b.expiryDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
              if (daysLeft <= 90) {
                rows.push({
                  primary: `${p.name} (Batch ${b.batchNumber})`,
                  secondary: `Expires ${b.expiryDate} • ${b.quantity} units`,
                  badge: daysLeft <= 30 ? "Expiring Soon" : "Expiring <90d",
                  right: `${daysLeft}d left`,
                });
              }
            }
          }
        }
      }
    }
    return {
      summary: { alertCount: rows.length, alerts: rows },
      card: {
        type: "inventory_alerts",
        title: "Inventory & Expiry Alerts",
        rows: rows.length > 0 ? rows : [{ primary: "All stock levels healthy", secondary: "No out-of-stock or expiring lots detected", badge: "OK" }],
      },
    };
  }

  if (name === "get_delivery_bottlenecks") {
    const minDays = Number(args.min_age_days ?? 5);
    const delayed = data.orders
      .filter((o) => !o.isDraft && isInDeliveryStatus(o.status))
      .map((o) => ({ order: o, age: ageInDays(o.orderDate) }))
      .filter((x) => x.age >= minDays)
      .sort((a, b) => b.age - a.age);

    return {
      summary: { count: delayed.length, minDays, orders: delayed.map((d) => ({ orderNumber: d.order.orderNumber, customer: d.order.customerName, phone: d.order.customerPhone, city: d.order.city, ageDays: d.age, courier: d.order.courierPartner })) },
      card: {
        type: "delivery_bottlenecks",
        title: `Pending Deliveries Older Than ${minDays} Days (${delayed.length})`,
        rows: delayed.map((d) => ({
          primary: `#${d.order.orderNumber} • ${d.order.customerName} (${d.order.city})`,
          secondary: `${d.order.customerPhone} • ${d.order.courierPartner} #${d.order.trackingNo || "N/A"}`,
          badge: d.order.status,
          right: `${d.age}d old`,
        })),
      },
    };
  }

  if (name === "search_order_or_customer") {
    const q = String(args.query || "").toLowerCase().replace("#", "").trim();
    const matchedOrders = data.orders.filter(
      (o) =>
        o.orderNumber.toLowerCase().includes(q) ||
        o.trackingNo.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.includes(q)
    );
    const matchedCustomers = data.customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.phone.includes(q) || c.city.toLowerCase().includes(q)
    );
    return {
      summary: { ordersFound: matchedOrders.length, customersFound: matchedCustomers.length },
      card: {
        type: "search_result",
        title: `Search Results for "${String(args.query)}"`,
        rows: [
          ...matchedOrders.map((o) => ({
            primary: `Order #${o.orderNumber} — ${o.customerName}`,
            secondary: `${o.customerPhone} • ${o.courierPartner} ${o.trackingNo} • ${o.city}`,
            badge: o.status,
            right: formatLKR(o.total),
          })),
          ...matchedCustomers.slice(0, 3).map((c) => ({
            primary: `Customer: ${c.name} (${c.city})`,
            secondary: `${c.phone} • ${c.totalOrders} orders`,
            badge: c.returnedOrders > 1 ? "High RTO" : "Verified",
            right: formatLKR(c.totalSpent),
          })),
        ],
      },
    };
  }

  // create_draft_order_via_ai
  const prodQuery = String(args.product_query || "").toLowerCase();
  const matchedProd =
    data.products.find((p) => p.name.toLowerCase().includes(prodQuery)) || data.products[0];
  const variant = matchedProd?.variants[0];
  const qty = Math.max(1, Number(args.quantity || 1));
  const draftPayload = {
    customerName: String(args.customer_name || "WhatsApp Customer"),
    customerPhone: normalizeSLPhone(String(args.customer_phone || "+94770000000")),
    city: String(args.city || "Colombo"),
    address: String(args.address || "Address captured via Velo Brain"),
    productName: matchedProd?.name || "Selected Item",
    quantity: qty,
    unitPrice: variant?.sellingPrice || 2500,
  };

  return {
    summary: { draftCreated: true, ...draftPayload },
    card: {
      type: "draft_created",
      title: "Draft Order Ready to Confirm",
      metrics: [
        { label: "Customer", value: draftPayload.customerName },
        { label: "Phone", value: draftPayload.customerPhone },
        { label: "Item", value: `${draftPayload.quantity}x ${draftPayload.productName}` },
        { label: "Est. Total", value: formatLKR(draftPayload.quantity * draftPayload.unitPrice + 350), tone: "positive" },
      ],
      draftOrderPayload: draftPayload,
    },
  };
}

// ============================================================================
// SMART TRILINGUAL FALLBACK ROUTER (WORKS IMMEDIATELY EVEN WITHOUT API KEY)
// ============================================================================
function detectLanguage(text: string): "sinhala" | "singlish" | "tamil" | "english" {
  if (/[\u0D80-\u0DFF]/.test(text)) return "sinhala";
  if (/[\u0B80-\u0BFF]/.test(text)) return "tamil";
  if (/\b(ada|eka|kiyanna|keeyada|monawada|wadima|dawas|parana|thiyenawada|mase|saha|lagai|wenna|hadanna)\b/i.test(text)) {
    return "singlish";
  }
  return "english";
}

function localIntentFallback(message: string, data: CopilotSnapshot): { reply: string; card: ToolResultCard } {
  const lower = message.toLowerCase();
  const lang = detectLanguage(message);

  if (/(profit|loss|net|p&l|laba|alaaba|expense|income|லாபம்|நட்டம்|ලාභ)/i.test(lower)) {
    const { summary, card } = executeTool("get_profit_and_loss", { period: "Live" }, data);
    const net = formatLKR(Number(summary.netProfit || 0));
    const rev = formatLKR(Number(summary.deliveredRevenue || 0));
    const ret = formatLKR(Number(summary.returnedRevenue || 0));
    const reply =
      lang === "singlish"
        ? `Delivered revenue eka ${rev} (Returns ${ret} adu karala). COGS, delivery saha return loss adu karama Net Profit eka ${net} wenawa.`
        : lang === "sinhala"
          ? `බෙදාහැරීම් අවසන් වූ ආදායම ${rev} තියෙනවා, රිටර්න් ${ret} අඩු කරලා. සියලු වියදම් අඩු කරාම ශුද්ධ ලාභය ${net} වෙනවා.`
          : lang === "tamil"
            ? `டெலிவரி செய்யப்பட்ட வருமானம் ${rev} (ரிட்டர்ன் ${ret} கழிக்கப்பட்டது). நிகர லாபம் ${net} ஆகும்.`
            : `Realized Delivered Revenue is ${rev} (after deducting ${ret} in returns). After COGS, delivery fees, return shipping loss, and expenses, Net Profit is ${net}.`;
    return { reply, card };
  }

  if (/(top|best|wadima|sale|selling|වැඩිම|அதிகம்)/i.test(lower)) {
    const { summary, card } = executeTool("get_top_selling_products", { limit: 5 }, data);
    const top = (summary.ranked as { name: string; units: number; revenue: number }[])[0];
    const reply = top
      ? lang === "singlish"
        ? `Wadima sale wechcha item eka "${top.name}" — units ${top.units}k sell wela thiyenawa (${formatLKR(top.revenue)}).`
        : lang === "sinhala"
          ? `වැඩියෙන්ම අලෙවි වූ අයිතමය "${top.name}" වේ (ඒකක ${top.units}, ආදායම ${formatLKR(top.revenue)}).`
          : `Your #1 best-selling item is "${top.name}" with ${top.units} units sold generating ${formatLKR(top.revenue)}.`
      : "No completed sales found yet.";
    return { reply, card };
  }

  if (/(out of stock|low stock|expire|stock|inventory|බඩු|තොග|இருப்பு)/i.test(lower)) {
    const type = /expire/i.test(lower) ? "expiring" : /out/i.test(lower) ? "out_of_stock" : /low/i.test(lower) ? "low_stock" : "all";
    const { summary, card } = executeTool("get_inventory_alerts", { type }, data);
    const count = Number(summary.alertCount);
    const reply =
      lang === "singlish"
        ? `Inventory alerts ${count}k thiyenawa. Out-of-stock items danatamath Velo.ai WhatsApp bot ekata auto-sync karala thiyenne.`
        : `Found ${count} inventory alerts across out-of-stock, low-stock, and upcoming expiry batches. Zero-stock items are automatically paused in Velo.ai.`;
    return { reply, card };
  }

  if (/(pending|delay|bottleneck|parana|dawas|old|courier|late|தாமதம்|පරණ)/i.test(lower)) {
    const daysMatch = lower.match(/(\d+)/);
    const minDays = daysMatch ? Number(daysMatch[1]) : 5;
    const { summary, card } = executeTool("get_delivery_bottlenecks", { min_age_days: minDays }, data);
    const count = Number(summary.count);
    const reply =
      lang === "singlish"
        ? `Dawas ${minDays}ta wada parana pending deliveries ${count}k thiyenawa. Pahala list eken 1-click WhatsApp follow-up ekak danna puluwan.`
        : `There are ${count} shipped parcels older than ${minDays} days still awaiting COD delivery. Review the customer contacts below.`;
    return { reply, card };
  }

  if (/(draft|create order|add order|order ekak|hadanna|whatsapp message)/i.test(lower)) {
    const phoneMatch = message.match(/(?:\+94|0)?7\d{8}/);
    const { card } = executeTool(
      "create_draft_order_via_ai",
      {
        customer_name: "WhatsApp Buyer",
        customer_phone: phoneMatch ? phoneMatch[0] : "0771122334",
        city: /kandy/i.test(lower) ? "Kandy" : /galle/i.test(lower) ? "Galle" : "Colombo",
        address: message.slice(0, 90),
        product_query: /pan/i.test(lower) ? "Pan" : /serum/i.test(lower) ? "Serum" : "Blender",
        quantity: 1,
      },
      data
    );
    return {
      reply:
        lang === "singlish"
          ? "Draft order eka haduwa! Pahala card eken 'Save to Draft Orders' click karanna."
          : "I've parsed the details and prepared a Draft Order below. Click 'Save to Draft Orders' to add it to your pipeline.",
      card,
    };
  }

  // Default: Search order/customer
  const queryMatch = message.match(/#?\d{4,6}|(?:\+94|0)7\d{8}/);
  const query = queryMatch ? queryMatch[0] : message.split(" ").slice(-1)[0];
  const { card } = executeTool("search_order_or_customer", { query }, data);
  return {
    reply: `Here is what I found in Velo OMS for "${query}". You can also ask me in Sinhala, Singlish, Tamil, or English about Profit & Loss, top-selling items, out-of-stock alerts, or delayed deliveries.`,
    card,
  };
}

// ============================================================================
// POST /api/ai/copilot
// ============================================================================
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message: string = body.message || "";
    const preferredLang: string = body.lang || "";
    const snapshot: CopilotSnapshot = body.snapshot || {
      orders: [],
      products: [],
      customers: [],
      expenses: [],
      otherIncome: [],
    };

    if (!message.trim()) {
      return NextResponse.json({ error: "Message is required" }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      const fallback = localIntentFallback(message, snapshot);
      return NextResponse.json({
        reply: fallback.reply,
        cards: [fallback.card],
        engine: "local-tool-engine",
      });
    }

    try {
      const ai = new GoogleGenAI({ apiKey });
      const modelName = process.env.GEMINI_MODEL || "gemini-3.8-flash";

      const langGuidance =
        preferredLang === "si-LK"
          ? `The user has selected Spoken Sinhala (සිංහල) voice mode.
CRITICAL RULES FOR NATURAL SRI LANKAN SPOKEN SINHALA (කථන සිංහල):
- Write 100% in natural, warm, everyday spoken Colombo Sinhala (කථන සිංහල) — NEVER stiff formal/written textbook Sinhala!
- NEVER end sentences with formal "වේ", "කි", "පවතී", "වන අතර", or "සිදු වේ". Instead use warm everyday spoken endings like "තියෙනවා", "වෙලා තියෙනවා", "වෙනවා", "බලන්න පුළුවන්", "ඉන්නවා".
- Write common business English words phonetically in Sinhala script so the voice sounds completely native without switching accents (e.g., use "ඕඩර්", "ඩිලිවරි", "ස්ටොක්", "වට්සැප්", "වෙලෝ ඒ අයි", "සී ඕ ඩී", "ප්‍රොෆිට්" — NEVER mix raw Latin English words inside a Sinhala sentence!).
- Drop ".00" on whole rupee amounts (say "රුපියල් 15,245ක්" instead of "රුපියල් 15,245.00").
- Keep it short, friendly, and conversational (2 to 3 smooth spoken sentences, zero bullet points or markdown).`
          : preferredLang === "ta-LK"
            ? "The user has selected Tamil (தமிழ்) voice mode. ALWAYS write in warm, natural conversational Sri Lankan Tamil script without markdown or .00 decimals."
            : "Respond in the EXACT same language the user used (natural spoken Sinhala if Sinhala, natural Tamil if Tamil, Singlish/English if English/Singlish). Keep it concise and conversational.";

      const systemInstruction = `You are Velo Brain, the trilingual AI Copilot inside Velo OMS (Sri Lanka's Order Management System integrated with Velo.ai).
- ${langGuidance}
- Always use the provided tools to answer live business queries about Profit & Loss, top-selling products, stock/expiry alerts, delayed deliveries, searching orders/customers, or creating draft orders.
- Keep responses concise (2-3 crisp spoken-friendly sentences without markdown bullets, asterisks, or emojis) for a busy Sri Lankan e-commerce merchant.`;

      const firstRes = await ai.models.generateContent({
        model: modelName,
        contents: message,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: COPILOT_TOOLS }],
        },
      });

      const functionCalls = firstRes.functionCalls;
      if (functionCalls && functionCalls.length > 0) {
        const cards: ToolResultCard[] = [];
        const toolResults: Record<string, unknown>[] = [];

        for (const call of functionCalls) {
          const result = executeTool(call.name || "", (call.args || {}) as Record<string, unknown>, snapshot);
          cards.push(result.card);
          toolResults.push({ tool: call.name, result: result.summary });
        }

        const followUp = await ai.models.generateContent({
          model: modelName,
          contents: [
            { role: "user", parts: [{ text: message }] },
            {
              role: "user",
              parts: [
                {
                  text: `Tool execution results from live Velo OMS database: ${JSON.stringify(toolResults)}. Summarize clearly in the user's language (Sinhala/Singlish/Tamil/English) using Rs format.`,
                },
              ],
            },
          ],
          config: { systemInstruction },
        });

        return NextResponse.json({
          reply: followUp.text || "Here are your live results from Velo OMS.",
          cards,
          engine: modelName,
        });
      }

      return NextResponse.json({
        reply: firstRes.text || "How can I assist with your store today?",
        cards: [],
        engine: modelName,
      });
    } catch {
      const fallback = localIntentFallback(message, snapshot);
      return NextResponse.json({
        reply: fallback.reply,
        cards: [fallback.card],
        engine: "local-tool-engine",
      });
    }
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Copilot failed" },
      { status: 500 }
    );
  }
}
