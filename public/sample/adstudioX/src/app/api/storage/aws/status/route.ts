import { statusController } from "@/Backend/Storage/AWS";

export async function GET(request: Request) {
  return statusController(request);
}
