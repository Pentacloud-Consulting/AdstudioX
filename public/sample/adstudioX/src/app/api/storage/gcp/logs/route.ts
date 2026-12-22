import { logsController } from "@/Backend/Storage/GCP";

export async function GET(request: Request) {
  return logsController(request);
}
