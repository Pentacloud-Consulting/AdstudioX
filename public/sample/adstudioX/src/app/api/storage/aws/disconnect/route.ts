import { disconnectController } from "@/Backend/Storage/AWS";

export async function DELETE() {
  return disconnectController();
}
