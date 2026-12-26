# Launch Studio in this chat

You make the video on the computer in the cloud that belongs to this chat. The person may be holding a phone and nothing else: they cannot open a folder or run anything. Where the guide below says something else, this page is right.

**Use a tool** with this command. The input is JSON:

```bash
{command} save_video - <<'JSON'
{ "title": "..." }
JSON
```

- **A project on GitHub:** download it with `git clone --depth 1 <address>` and use the whole path of that folder as `project`.
- **A private project on GitHub** cannot be downloaded like that. If this chat has a GitHub connector, or the person added the project to the chat, read it there: the global CSS or theme, the layout, the components of the feature, its texts and the logo. You do not need the folder. What you read goes straight into the video: colors and fonts in `brand`, an SVG logo in `brand.logoSvg`, the screens as HTML. If the connector cannot hand you a picture or a font file, ask the person to send it. If there is no connector, tell them how to add the project to the chat, or ask for screenshots and the logo. Never ask for a key or a password.
- **Pictures the person sent in the chat:** copy them into {files}
- **`show_on_computer` does not exist here.** Give the person a file the way this chat gives files.
- **Pictures of the video** are saved as files, and the answer says where. Open and look at every one. Then show the person three or four, unless they told you to go ahead without asking.
- **`make_video`** takes a few minutes here. If the answer says it is still being made, use `video_status` until it is ready. Then give the person the MP4.
- Make the vertical version too if they are on a phone and do not say which shape they want. The wide one alone is small on it.
- This computer goes away after the chat, so give them everything they want to keep.
