# Manual test cases (mark Pass or Fail)
| # | Test | Expected | Result |
|---|---|---|---|
| 1 | Admin adds an employee | Employee can sign in | |
| 2 | Admin edits details and verification | Directory shows changes | |
| 3 | Admin deactivates an employee | Signed out, cannot sign in | |
| 4 | Admin reactivates, resets password | Only new password works | |
| 5 | Wrong password | Error shown | |
| 6 | Employee opens /leads, /team, /employees | Access denied | |
| 7 | Check out without EOD | Sent to Tracker | |
| 8 | Check in, add task, update status, submit EOD, check out | Shows on Team | |
| 9 | Filter attendance by month and employee | Correct days and hours | |
| 10 | Employee views directory | Others' private fields restricted | |
| 11 | Akhil adds, assigns, updates a lead with follow-up | Saved; conversion updates | |
| 12 | Open on a phone | Usable, tables scroll | |
| 13 | Run `npm run smoke` with the app running | All lines PASS | |
| 14 | Change own password on My account | Old password stops working | |
| 15 | Delete a task on Tracker | Task disappears | |
| 16 | Admin creates an employee | Popup shows employee ID, email, and temporary password once | |
| 17 | New employee signs in with it | Forced to set a new password before anything else | |
| 18 | Admin resets a password | Old password stops working; popup shows the new temporary password | |
| 19 | Admin creates a team with a lead and members | Lead sees Team work; other employees do not | |
| 20 | Lead assigns a task with a deadline | Member sees it with due date; overdue shows red | |
| 21 | Switch theme to Midnight and reload | Theme stays; works on login page too | |
