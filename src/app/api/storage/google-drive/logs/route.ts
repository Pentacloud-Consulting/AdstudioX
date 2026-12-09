import { logsController } from "@/Backend/Storage/Google Drive";

export async function GET(request: Request) {
  return logsController(request);
}
