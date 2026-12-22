import { testController } from "@/Backend/Storage/AWS";

export async function POST(request: Request) {
  return testController(request);
}
