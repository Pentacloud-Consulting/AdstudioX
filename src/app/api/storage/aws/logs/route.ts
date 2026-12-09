import { logsController } from "@/Backend/Storage/AWS";

export async function GET(request: Request) {
  return logsController(request);
}
