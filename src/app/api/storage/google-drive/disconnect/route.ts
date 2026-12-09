import { disconnectController } from "@/Backend/Storage/Google Drive";

export async function DELETE() {
  return disconnectController();
}
