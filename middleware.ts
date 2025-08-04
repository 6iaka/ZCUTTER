import { withAuth } from 'next-auth/middleware';

export default withAuth({
  pages: {
    signIn: '/login',
  },
});

export const config = {
  matcher: [
    /*
     * Only protect the root route ('/')
     * This means users must be authenticated to access the home page
     * Once authenticated, they can access all other pages without restrictions
     */
    '/',
  ],
}; 