# Gomi Gacha

Gomi Gacha helps residents of Nakano City, Tokyo, sort household waste from a phone photo. Take one picture of several items and get a separate result for each, with its disposal category and any preparation steps.

For example, a single scan can explain where to put a PET bottle’s cap and label, how to prepare a drink can, and how to sort a food tray depending on whether it rinses clean. If an item can’t be identified, the app asks for a retake and keeps the other results visible.

Built for Applied AI Hackathon Tokyo, the Phase 1 backend uses Nebius Token Factory to identify items and matches the results against Nakano’s waste catalog and reviewed disposal rules.

- [Backend setup and API](backend/README.md)
- [Phase 1 product requirements](docs/PRD.md)
- [Nakano data sources and photo analysis flow](docs/reference/nakano/README.md)

## Contributing

Start feature branches from `develop` and open pull requests back into `develop`. Keep `main` for stable milestones.
