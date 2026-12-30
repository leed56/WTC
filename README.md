This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.


## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Staff portal and database setup

Run the idempotent SQL in `supabase/schema.sql` in the target Supabase project
before deploying. It restricts raw certificate reads and installs the job,
invoice, and staff sign-in functions. Take a database backup before upgrading
an existing project. Review any legacy certificates without an explicit
`Issued` status before reissuing them.

Set `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`),
`SUPABASE_SERVICE_ROLE_KEY`, `STAFF_ACCESS_PIN`, and a separate random
`STAFF_SESSION_SECRET` in the server environment. Configure AI and WhatsApp
provider credentials on the server. Set `ENABLE_STAFF_PORTAL=true` only on
deployments intended to serve staff.

Create an intake from the job tracker to generate its matching invoice.
Use the receipt button on that job to reopen the linked invoice. Report
drafts and changes to existing jobs and linked invoices save after a short
pause. Publish a certificate separately when it is ready for public lookup.
