import { testController } from "@/Backend/Storage/GCP";

export async function POST(request: Request) {
  return testController(request);
}
