# What this app is for

EMK Desktop Media helps you organize and explore your local photo/video library with AI-assisted features.

## Key points for non-technical users

- Your library is desktop-first and local-first.
- AI features help you find and understand media faster.
- You can use classic browsing and filtering even without advanced AI setup.
- Some AI features depend on external model runtimes or model files, which have their own licenses.

## How it is different from a typical media app

- Strong focus on desktop workflows and local libraries.
- Architecture designed to share core packages between desktop and web clients.
- AI-focused experience for semantic search, metadata enrichment, and face/person workflows.

## Separate libraries

You can keep separate collections, for example family photos and documents. Each one is a
**library**, with its own folders, albums and people. You start with one, called **My library**.

- **Create one:** click the library button at the bottom of the sidebar, next to **Settings**, then
  **New library**. Type a name and click **Create and open**.
- **Open another one:** pick it from the same button. The app restarts. If something is still
  running, the app asks before it stops it.
- **Rename or remove:** choose **Manage libraries** in that menu.
- You can have up to 10 libraries.

Good to know:

- People are not shared. Name a person again in each library.
- A folder can be in one library only.
- If you move a file into another library's folder, the app analyses it again there. Its albums
  and face names do not move with it.
- Removing a library hides it. Its files stay on your computer, so this frees no disk space. You
  can restore it in Settings. Your photos are never deleted by this.
- To remove a folder, right-click it in the sidebar and choose **Remove from library**. Your files
  stay on your disk. The app also keeps what it knows about them, so they can still show up in
  albums, people and search.
- If you want the app to forget the files, turn on **Also delete what the app knows about its …
  files** when it asks. It is off each time. AI results, face names, ratings and album entries of
  these files are then lost, and **this cannot be undone**. People and albums themselves stay, and so
  does everything about files that another folder of the library also contains. If you added the same
  files twice, for example through a network drive, make sure that the drive is connected first. The
  app cannot always tell that two different network shares, or two hard links, lead to the same files.
- If deleting stops halfway, the folder stays in the list. Remove it again to finish.
- Deleting takes about 15 seconds for 10,000 files and a minute for 40,000. The database file does
  not get smaller, but the app uses the free space again.
- To move a folder, for example with documents, to another library: remove it here first, with
  that option on if this library should forget it. Then open the other library and add it there. The app does not add a folder that is still in another
  library. It analyses the files again there. You can only remove a folder that you added yourself,
  not one inside it.
- Settings and downloaded AI models are the same for all libraries.
- If a library cannot be opened, the app says why. You can try again or open another library.
