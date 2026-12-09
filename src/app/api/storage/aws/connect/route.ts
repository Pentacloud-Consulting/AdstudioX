import { connectController } from "@/Backend/Storage/AWS";

export async function POST(request: Request) {
  return connectController(request);
}
