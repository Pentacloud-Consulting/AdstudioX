import { statusController } from "@/Backend/Storage/Google Drive";

export async function GET(request: Request) {
  return statusController(request);
}
