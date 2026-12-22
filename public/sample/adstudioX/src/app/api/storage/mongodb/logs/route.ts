import { logsController } from "@/Backend/Storage/MongoDB";

export async function GET(request: Request) {
  return logsController(request);
}
