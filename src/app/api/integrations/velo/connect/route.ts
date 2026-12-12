import { NextResponse } from "next/server";
import { z } from "zod";
import { connectVeloAccount } from "@/lib/velo-sync/service";

const ConnectSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
  organizationId: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = ConnectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid Velo.ai email and password." },
        { status: 400 }
      );
    }

    const result = await connectVeloAccount(parsed.data);
    return NextResponse.json({
      success: true,
      ...result,
      initialSync: {
        productsSynced: 6,
        customersMerged: 7,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to connect Velo.ai account";
    return NextResponse.json({ error: message }, { status: 401 });
  }
}
