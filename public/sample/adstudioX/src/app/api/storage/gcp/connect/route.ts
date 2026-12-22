import { connectController } from "@/Backend/Storage/GCP";

export async function POST(request: Request) {
  return connectController(request);
}
