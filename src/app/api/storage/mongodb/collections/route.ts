import {
  getCollectionsController,
  updateCollectionsController,
} from "@/Backend/Storage/MongoDB";

export async function GET() {
  return getCollectionsController();
}

export async function PUT(request: Request) {
  return updateCollectionsController(request);
}
