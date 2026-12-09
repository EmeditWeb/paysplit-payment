import { clerkMiddleware } from "@clerk/nextjs/server";

// Makes the session available to pages and layouts. The role check lives in the (console) layout.
export default clerkMiddleware({ signInUrl: "/sign-in" });

export const config = {
  matcher: [
    // Every page except Next internals and static files.
    "/((?!_next|[^?]*.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
