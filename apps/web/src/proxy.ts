import { clerkMiddleware } from "@clerk/nextjs/server";

// Makes the session available to pages and layouts. Access checks live next to the data they protect:
// the (app) and (auth) route group layouts, and the API.
export default clerkMiddleware({ signInUrl: "/sign-in", signUpUrl: "/sign-up" });

export const config = {
  matcher: [
    // Every page except Next internals and static files.
    "/((?!_next|[^?]*.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
