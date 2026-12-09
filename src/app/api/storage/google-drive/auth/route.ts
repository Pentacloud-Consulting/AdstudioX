import { authUrlController } from "@/Backend/Storage/Google Drive";

export async function GET() {
  return authUrlController();
}
