import { connectController } from "@/Backend/Storage/MongoDB";

export async function POST(request: Request) {
  return connectController(request);
}
