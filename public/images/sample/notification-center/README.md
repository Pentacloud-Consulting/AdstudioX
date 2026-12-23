# Notification center (bell icon)

Built on `main` at commit `5e96750`. Copy each file to the same path in the project.

## New files
- `src/Backend/Notifications/types.ts`
- `src/Backend/Notifications/store.ts`
- `src/Backend/Notifications/sync.ts`
- `src/Backend/Notifications/feed.ts`
- `src/app/api/notifications/route.ts`
- `src/Frontend/DashBoard/Components/NotificationCenter.tsx`
- `tests/notifications.test.ts`

## Files to replace
- `src/Frontend/DashBoard/Components/Top Bar.tsx`: the old bell is now the `NotificationCenter` component.
- `src/app/api/integrations/linkedin/community/posts/route.ts`: one import and two calls to `notifyLinkedInPostPublished`.

If either file changed after commit `5e96750`, merge the change instead of replacing the file.
No Meta files were changed. No new packages are needed.

## How it works
- Facebook and Instagram comments and messages are read from `inbox_messages`, and posts from `publish_records`.
- While someone has the dashboard open, the bell runs the existing `syncWorkspaceInbox` and reads recent posts and like counts from Meta, at most every 10 minutes per workspace.
- LinkedIn is checked at most every 2 hours: the 3 newest posts per Page. Checks stop at 50% of the daily LinkedIn limit.
- LinkedIn comments show as a count only. No commenter name or comment text is stored.
- New collections in the platform database: `notification_events`, `notification_posts`, `notification_accounts`, `notification_syncs`, `notification_reads`. They and their indexes are created automatically. Events are deleted after 90 days.

## Optional setting
`LINKEDIN_NOTIFICATION_SYNC_MINUTES` (default 120, minimum 15). Lower it after LinkedIn approves Standard tier. The daily limits in `src/Backend/LinkedIn/usage.ts` must also be raised then.

## Check after adding
1. `npx vitest run`
2. `npm run build`
3. Publish a post and add a comment from another account, then open the bell and press refresh.
