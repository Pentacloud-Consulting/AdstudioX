import {
  getFoldersController,
  updateFoldersController,
} from "@/Backend/Storage/Google Drive";

export async function GET() {
  return getFoldersController();
}

export async function PUT(request: Request) {
  return updateFoldersController(request);
}
