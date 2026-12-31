# Retake — Conversational Product Photography & Video Workspace

**One product. Multiple campaigns.** A seller can take a product from an ordinary phone photo to a campaign still, refine the background and request a short clip in the same thread. Built by K Sriram for GoStudio.ai.

[Open the public workspace](https://retake.steelybaton16.chatgpt.site) to generate an image with Cloudflare FLUX or try the AI Horde queue. Run this repository locally with a funded fal AGENT key to test the assignment workflow.

> **Note for GoStudio reviewers · K Sriram**
> I integrated the official fal Agent SDK. My live fal test returned an insufficient credits error, so I could not verify fal generation or editing. I’ve asked GoStudio about test access. To try the public workspace without credentials or a GPU, choose **Perfume** under **Make a campaign card**. The samples are prepared illustrations.

## Version 1

- Prepare a crop locally and export a JPEG. Save a text brief when AI is unavailable.
- Describe a shot or choose an editable starter. Attach one image, short video or supported HTTPS link per turn.
- Follow the agent’s activity, answer questions and review approval requests. Open images full size, play clips inline and save originals.
- Select a specific result as a reference, then request a revision or image-to-video conversion. Keep prior versions visible.
- Reopen a conversation on this device and resume interrupted requests using saved identifiers.

## Version 2, in priority order

1. **Side-by-side comparison** helps a seller find label drift or changes to product proportions.
2. **Cloud storage and accounts** keep approved files available across devices after temporary links expire.
3. **Saved creative recipes** reproduce a consistent look across a product collection.
4. **Cost estimates and budgets** help users decide whether to proceed before spending credits.

## Verification status

A production build and automated checks exercise the UI, route validation, SDK request construction and recovery. Provider responses in the tests are simulated. Live generation, storage permissions, output quality and paid editing still require verification with a funded fal account. This repository uses only fal for generation. When the server key is absent, the composer switches to local brief export. The availability check only confirms configuration and does not check credits.

## Try it without credits

**Cloudflare FLUX on the public website** — Choose Image, enter a short product description with no attachment and select **Generate with FLUX**. Confirm with **Generate one image**. Save the original or choose **Edit & export** to crop, add a headline and save a JPEG. The demo allows 30 FLUX requests per UTC day across all visitors, with 30 seconds between requests. Credentials stay on the server.

**AI Horde on the public website** — For the alternative queue, select **Generate image**, and review the disclosure before pressing **Send to AI Horde**. The preview sends this text directly to [AI Horde](https://aihorde.net/) using anonymous access. Volunteer workers process the request and prompts and images may be shared for training. Do not enter personal information or confidential product details. Anonymous jobs can take 40 minutes or longer. A local request ID allows checking the job after a refresh until the result expires.

The public text-to-image experiment is separate from the assessment implementation. It cannot verify fal generation, editing, tool calls or video. The download icon saves the brief locally without submitting it.

The hosted preview includes a campaign card editor. Pick Perfume, Headphones or Soda, edit the headline, choose a crop and a color treatment, then select **Save JPEG**. The editor uses the browser canvas. An experimental model download proved unreliable and was removed from the public interface. This editor is separate from fal generation and is exclusive to the hosted preview.

No key is needed to prepare an image or write a brief. Attach a local JPEG, PNG or WebP with the paperclip, select **Frame**, choose an aspect ratio, adjust the crop and select **Save JPEG**. Use **Use crop** to attach the new version instead. Cropping runs in your browser, flattens transparency on white and limits the longest edge to 2048 pixels. The original file stays unchanged.

With generation off, choose a starter, revise the prompt and use the download button to save a text brief. The brief does not include the reference file. No generation or media upload is attempted by these local actions.

## Quick start

Use Node.js 22.22+ (tested on Node 24) and npm. From the repository root run `npm ci`. Set **FAL_KEY** privately on the server using an AGENT-preset key from [fal](https://fal.ai/dashboard/keys). Use an existing environment variable, .env.local or .env. If neither file exists, copy .env.example to .env.local and fill in only FAL_KEY for local use. Keep existing credentials intact. Restart Next.js after changes.

```sh
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). With fal configured, Enter sends. With generation off, Enter downloads the brief. Shift+Enter inserts a line. Click a starter to edit it before sending. Paid work can begin on send. Use files you have permission to share with fal. Keep a copy of any approved output.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Run ESLint |
| `npm run check` | Check strict TypeScript |
| `npm run build` | Build the Next.js app for production |
| `npm start` | Serve the production build on loopback |
| `npx playwright install chromium` | Install the test browser once |
| `npm test` | After building, run the offline suite on port 3100 |

The test runner clears the server key for the test process. Use CHROMIUM_PATH to select a compatible local Chromium. Set CAPTURE=1 to replace the two welcome screenshots. Tests use a two-second solid colour WebM for playback and locally stored media for browser fixtures. The three editorial starter photographs were made specifically for this interface with an image generation tool. They are illustrative prompt examples, separate from fal results.

## Screenshots

![Retake desktop composer and campaign starters](docs/desktop.png)

<img alt="Mobile workspace with stacked starters" src="docs/mobile.png" width="320">

## Architecture

Next.js App Router, React and strict TypeScript power the interface. Tailwind CSS handles utility styles alongside the responsive stylesheet, Geist provides typography and Lucide provides icons. IndexedDB stores chat records through idb. Zod validates requests.

| Area | Responsibility |
| --- | --- |
| app/page.tsx, Composer, Questions and Media | Render actual snapshots and controls. Only an explicit send, answer or resume can trigger a mutation. |
| app/useStudio.ts and lib/studio.ts | Persist the outgoing operation before sending, then save the accepted snapshot before polling. |
| app/api/upload/route.ts | Check upload size, MIME type and file signatures. Send accepted files to fal storage with neutral filenames. |
| app/api/agent/route.ts | Use createFalClient().agent from @fal-ai/client 1.11.0-alpha.4. Translate responses into a small UI contract. |
| lib/server.ts and lib/contracts.ts | Keep credentials server-side, check access, limit requests, validate URLs and map errors. |

The browser sends a create command with a random idempotency key. The handler calls responses.create and returns the accepted response. The client polls responses.retrieve about every 2.4 seconds and replaces the current snapshot. A conversation ID groups edits. A response ID tracks one job. A fal.input_artifact points to a chosen result. Pending answers use responses.answer on the existing job. Each answer has a separate persisted key.

If acknowledgement is lost, **Resume request** reuses the saved command and key. With a known active job it reads the response instead. If fal saved an answer but could not resume, retrying the same answer uses the original key. **Check status** reads the job directly. A stopped observer does not cancel the upstream job. Avoid sending a copied draft until the original job is accounted for. A new submission has a new key and may be charged.

The [SDK quickstart](https://fal.ai/docs/documentation/agent/sdk/quickstart), [recovery guide](https://fal.ai/docs/documentation/agent/sdk/responses), [input guide](https://fal.ai/docs/documentation/agent/sdk/inputs) and [media guide](https://fal.ai/docs/documentation/agent/sdk/media) describe the alpha contracts. Check the pinned types before upgrading.

## Live acceptance check

Only run with an approved budget. Check the provider balance and spending controls first. Stop if the likely next charge is unclear.

1. Start with Image and Auto. Request one studio photograph of a blue mug. Verify a real image opens, downloads and appears after refresh.
2. Select **Use as reference**. Ask to change only the surface to white marble. Check the handle, label, colour and viewpoint against the first result.
3. Start a new conversation with a small owned photo. Confirm upload and revision. If the agent asks for clarification, answer it and check that the job continues. Try a supported public media URL and a short MP4 separately.
4. Only within the remaining budget, select a still, switch to Video and request a five-second slow push-in. Review any approval, then verify playback and the original file.
5. Reload during a running job. Resume and confirm the response ID stays the same. Check the provider activity for duplicate requests.

## Deployment and limits

The standard Next.js build needs a Node server. Run locally or behind a trusted private gateway. The local scripts bind to 127.0.0.1. Do not expose the loopback listener directly. For remote access set RETAKE_ORIGIN to the exact HTTPS origin without a trailing slash and RETAKE_PROXY_SECRET to a random value of at least 32 characters. A trusted access gateway must authenticate the reviewer, strip incoming x-retake-proxy and inject its own matching header. Keep both secrets outside the browser. Confirm unauthenticated requests receive 403. The local rate limiter is per process and is not a spending cap. Remote use requires upstream access controls and budget limits.

- The public preview keeps paid fal generation disabled. Reviewers should run this repository locally with their own fal credentials. No public paid endpoint is provided.
- Use a single trusted user per deployment. There is no account isolation for shared fal resources. A single tab should edit a chat at a time.
- Uploads accept JPEG, PNG, WebP, MP4 and WebM up to 4 MB. File headers are screened without deep decoding. The key must be allowed to upload to fal storage. Supported direct links use fal.media, images.unsplash.com, images.pexels.com or videos.pexels.com. Video links need a .mp4 or .webm path.
- Model capabilities, aspect settings permissions and credits vary. Try Auto if a ratio is rejected. Text fidelity, likeness and exact motion duration need human review.
- IndexedDB holds conversation metadata and media pointers. References may expire. Refresh link asks fal for the artifact again if a preview fails. Download may require Original and Save As if the CDN blocks cross-origin reads. Clearing browser data removes local history.
- Monitoring pauses after five minutes. Resume to continue. The app limits simultaneous submissions within a tab. Idempotency depends on provider retention.

[One-page product write-up](Retake-Writeup.pdf) · [Demo script](DEMO.md)
