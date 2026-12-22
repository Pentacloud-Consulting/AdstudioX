import { testController } from "@/Backend/Storage/MongoDB";

export async function POST(request: Request) {
  return testController(request);
}
