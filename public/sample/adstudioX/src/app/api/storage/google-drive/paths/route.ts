import {
  getPathsController,
  updatePathsController,
} from "@/Backend/Storage/Google Drive";

export async function GET() {
  return getPathsController();
}

export async function PUT(request: Request) {
  return updatePathsController(request);
}
