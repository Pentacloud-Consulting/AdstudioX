import { statusController } from "@/Backend/Storage/GCP";

export async function GET(request: Request) {
  return statusController(request);
}
