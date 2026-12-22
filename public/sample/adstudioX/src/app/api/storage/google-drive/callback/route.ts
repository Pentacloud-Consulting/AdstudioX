import { callbackController } from "@/Backend/Storage/Google Drive";

export async function GET(request: Request) {
  return callbackController(request);
}
