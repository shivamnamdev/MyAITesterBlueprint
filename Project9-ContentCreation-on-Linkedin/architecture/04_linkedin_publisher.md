# SOP 04: LinkedIn Publisher (`tools/linkedin_publisher.py`)

## Goal
Deterministically publish ONLY approved/scheduled/on-demand posts to Shivam Namdev's LinkedIn profile via LinkedIn REST/UGC APIs.

## Hard Invariant
- **NEVER** publish an item whose status is `pending_approval` or `rejected` unless explicitly triggered by the user clicking **Post Now** (which records explicit approval).

## Logic
1. Load `LINKEDIN_ACCESS_TOKEN` and `LINKEDIN_PERSON_URN` (auto-fetch via `/v2/userinfo` if URN is missing).
2. Build full post commentary (`post_text` + formatted `hashtags`).
3. **Text-only:** `POST https://api.linkedin.com/v2/ugcPosts` (or `/rest/posts` with `LinkedIn-Version`).
4. **Image post:**
   - Register upload via `/v2/assets?action=registerUpload` (`urn:li:digitalmediaRecipe:feedshare-image`).
   - `PUT` binary PNG/JPG to the returned `uploadUrl`.
   - Create `ugcPosts` share with `shareMediaCategory: "IMAGE"` and the asset URN.
5. **Video post:**
   - Register upload (`urn:li:digitalmediaRecipe:feedshare-video`), `PUT` MP4 binary, then create `ugcPosts` share with `shareMediaCategory: "VIDEO"`.
6. On success: update item `status = "posted"`, `posted_at = now`, `linkedin_response.post_urn = <urn>`.
7. On failure: update item `status = "failed"`, `linkedin_response.error_message = <error>` so it appears in **Failed content** with a one-click **Retry** button.

