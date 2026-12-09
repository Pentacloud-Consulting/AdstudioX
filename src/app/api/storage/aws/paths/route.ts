import {
  getPathsController,
  updatePathsController,
} from "@/Backend/Storage/AWS";

export async function GET() {
  return getPathsController();
}

export async function PUT(request: Request) {
  return updatePathsController(request);
}
