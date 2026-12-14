# Camera and phone testing

The live camera shows a fixed square guide. **Take photo** uses only the image inside that guide, releases the stream, and starts making the card. The back arrow returns to capture. The file picker remains available if browser camera access is unavailable.

## Local HTTPS on a phone

1. Run `npm run dev:https` from the project directory.
2. Use the LAN HTTPS URL printed by the script on a phone connected to the same network.
3. For iPhone development, transfer and install only the public `.certs/root.crt` certificate. Enable trust under Settings → General → About → Certificate Trust Settings. Keep all private keys on the development computer.
4. Allow camera access in the browser, take a photo, check the automatic outline, swipe the card, and add it to the album. Reload, find it in the album, and save the PNG. To try again, use the card’s back arrow.
5. Remove the local development certificate profile after testing. The generated certificates expire after seven days.

Use a normally trusted HTTPS certificate for a public deployment.

## Browser checks

Start Vite with `npm run dev`. With Chrome installed, run:

```sh
PLAYWRIGHT_BASE_URL=http://127.0.0.1:5173 PLAYWRIGHT_CHANNEL=chrome npm run test:browser
```

The camera suites use synthetic video and check crop boundaries, JPEG content, and track release. A real phone check is separate.
