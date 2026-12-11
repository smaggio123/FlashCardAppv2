// Runs before the app starts in the browser, so this listener is ahead of the
// router's.
import { installPopGuard } from "@/lib/pop-guard";

installPopGuard();
