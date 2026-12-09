import { statusController } from "@/Backend/Storage/MongoDB";

export async function GET(request: Request) {
  return statusController(request);
}
