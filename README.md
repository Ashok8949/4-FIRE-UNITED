# 🔥 4 FIRE UNITED — Official Esports Website

<p align="center">
  <strong>4 FIRE UNITED (4FU)</strong>
</p>

<p align="center">
  A premium esports platform built for team management, player profiles,
  tournaments, media, communication and competitive gaming.
</p>

---

## 🎮 About 4 FIRE UNITED

**4 FIRE UNITED (4FU)** is a modern esports platform designed to provide a complete digital experience for an esports team.

The platform includes a public esports website, dynamic player profiles, player dashboard, tournament registration, gallery, gameplay clips, announcements, live chat, notifications, Game Center and a complete admin CMS.

The platform uses Firebase services for dynamic data and authentication, along with Cloudinary for media management.

---

# 🚀 Features

## 🏠 Public Website

- Modern and responsive esports homepage
- Premium team branding
- Team information
- Featured players section
- Dynamic player profiles
- Tournament information
- Gallery
- Gameplay clips
- Announcements
- Contact section
- Responsive desktop and mobile design

---

# 👤 Player Profiles

4FU provides dynamic profiles for team players.

### Features

- Dynamic player profiles
- Player name
- Player role
- Team information
- Player statistics
- Featured player system
- Owner / priority player support
- Social media links
- Favorite weapon
- Weapon loadout
- Player gallery
- Gameplay clips
- Player content
- Live status
- My Content section
- Player dashboard
- Premium share card
- QR code profile sharing

---

# 📊 Player Dashboard

Players have access to a dedicated dashboard.

### Dashboard Features

- Profile information
- Player statistics
- Live status
- My Content
- Gallery/photos
- Gameplay clips
- Live chat
- Notifications
- Game Center
- Profile sharing
- QR-based profile sharing

---

# 🎮 Game Center

The Game Center allows players to manage games displayed on their profiles.

### Features

- Add games to player profiles
- Select games to display
- Game/app links
- Player-specific game section
- Direct game/app launching where supported

---

# 🏆 Tournament System

4FU includes a tournament registration and management system.

### Features

- Tournament management
- Tournament registration
- Tournament information
- Registration status
- Admin tournament controls
- Tournament editing
- Tournament management

### Supported Formats

- 🏆 4v4
- ⚔️ 2v2
- 🔥 1v1

The registration system can collect leader/team information according to the selected tournament format.

---

# 🖼️ Gallery & Media

The platform includes a complete media management system.

### Gallery Features

- Gallery management
- Image uploads
- Team photos
- Player photos
- Media management
- Player content
- Cloudinary image hosting

---

# 🎥 Gameplay Clips

Players and admins can manage gameplay content.

### Features

- Gameplay clip uploads
- Gameplay clip management
- Player-specific clips
- Admin clip manager
- Clip deletion
- Clip search

---

# 📢 Announcements

The platform provides a dynamic announcement system.

### Features

- Create announcements
- Edit announcements
- Delete announcements
- Display announcements
- Admin announcement management

---

# 🔔 Notifications

4FU includes a notification system for important platform updates.

### Features

- Admin notifications
- Player notifications
- Important update notifications
- Notification collection
- Admin priority support
- Firebase Cloud Messaging integration

---

# 💬 Live Chat

The player dashboard includes a live chat system.

### Features

- Player live chat
- Real-time chat experience
- Chat messages
- Chat notifications
- Admin-priority communication

---

# 🔐 Admin Panel

4FU includes a complete Firebase-powered Admin CMS.

### Admin Features

- 🔐 Admin Login
- 📊 Admin Dashboard
- 👥 Player Manager
- ➕ Add Player
- ✏️ Edit Player
- 🏆 Tournament Manager
- ✏️ Edit Tournament
- 🖼️ Gallery Manager
- 🎥 Gameplay Clips Manager
- 📢 Announcement Manager
- 💬 Messages Manager
- 📝 Join Applications Manager
- 🔔 Notifications
- ⚙️ Website Settings

---

## 👥 Player Manager

Admins can:

- Add players
- Edit players
- Delete players
- Update player information
- Set featured players
- Manage player ordering
- Manage player statistics
- Manage weapons
- Manage social links
- Manage profile content

---

## 🏆 Tournament Manager

Admins can:

- Create tournaments
- Edit tournaments
- Delete tournaments
- Manage tournament information
- Manage registrations

---

## 🖼️ Gallery Manager

Admins can:

- Upload images
- Add gallery content
- Manage gallery items
- Delete gallery items

Cloudinary is used for image uploads and media hosting.

---

## 🎥 Gameplay Clips Manager

Admins can:

- Add gameplay clips
- Manage clips
- Delete clips
- Search clips
- Manage player content

---

## 📢 Announcement Manager

Admins can:

- Create announcements
- Edit announcements
- Delete announcements
- Manage website announcements

---

## 💬 Messages Manager

Contact form messages are stored for admin management.

The system can also create notification data for important incoming messages.

---

## 📝 Join Applications Manager

Admins can manage player/team join applications submitted through the website.

---

## ⚙️ Website Settings

The admin panel provides dynamic website settings.

Settings are stored and retrieved through Firebase Firestore.

---

# 🌍 4FU World Explorer

4FU includes an interactive **World Explorer**.

### Features

- Interactive 3D globe
- Country-based exploration
- Clickable countries
- Animated country information
- Responsive interface
- Desktop support
- Mobile support

### Technologies

- Globe.gl
- TopoJSON

---

# 📱 Premium Player Share Card

4FU includes a premium player sharing system.

### Features

- Premium player card
- Player information
- Team branding
- QR code
- Profile sharing
- Scan QR to open player profile
- Shareable player profile design

---

# ☁️ Cloudinary Integration

Cloudinary is used for media and image management.

### Used For

- Player images
- Profile images
- Gallery images
- Media assets
- Gameplay-related media

---

# 🔥 Firebase Integration

Firebase is one of the core technologies used by the 4FU platform.

### Firebase Services

- Firebase Firestore
- Firebase Authentication
- Firebase Hosting
- Firebase Cloud Messaging
- Firebase Cloud Functions

---

# 🗄️ Firestore Collections

The project uses collections including:

```text
players
tournaments
gallery
contactMessages
joinApplications
announcements
notifications
settings
```

---

# 🛠️ Technologies Used

## Frontend

- HTML5
- CSS3
- JavaScript
- Responsive Web Design

## Backend & Cloud Services

- Firebase Firestore
- Firebase Authentication
- Firebase Hosting
- Firebase Cloud Messaging
- Firebase Cloud Functions

## Media

- Cloudinary
- Cloudinary Image Uploads

## Interactive Features

- Globe.gl
- TopoJSON
- QR Code Integration

## Development Tools

- Visual Studio Code
- Git
- GitHub
- Firebase Console

---

# 📂 Project Structure

The repository keeps the existing website paths at the root because Firebase Hosting currently serves `.`. Cloud Worker and Firebase Functions code are isolated in their own directories. See [Repository Structure & Development Guide](docs/REPOSITORY_STRUCTURE.md) for the canonical directory map, ownership rules, local checks and deployment boundaries.

```text
4-FIRE-UNITED/
├── index.html, *.html       # Public website pages (existing URLs preserved)
├── admin/                   # Admin CMS and automation dashboard UI
├── CSS/, js/, images/       # Website styles, browser scripts and assets
├── players/, data/, audio/  # Website/player content and static data
├── 4fu-automation-worker/   # Cloudflare automation Worker, D1 migrations and tests
├── 4fu-freefire-backend/    # Separate Free Fire backend Worker
├── firebase-functions/     # Firebase Functions codebase (codebase: functions)
├── functions/               # Legacy/default Firebase Functions codebase
├── android-console-api/     # Android publishing/API utilities
├── app/                     # Android app assets/build outputs
├── docs/                    # Architecture, audits and operations docs
├── .github/workflows/       # CI checks
├── firebase.json            # Hosting + Functions configuration
└── package.json             # Root project metadata
```

**Important:** Do not move the root website files or change Firebase Hosting's `public: "."` setting as part of cleanup without a separate URL/deployment migration. The two Firebase Functions codebases and the two Cloudflare Workers are separate deployable services.

---

# 📊 Main Modules

| Module | Description |
|---|---|
| 🏠 Home | Main esports website |
| 👤 Players | Dynamic player profiles |
| 📊 Dashboard | Player dashboard |
| 🎮 Game Center | Player game management |
| 🏆 Tournaments | Tournament registration and management |
| 🖼️ Gallery | Team and player media |
| 🎥 Clips | Gameplay clips |
| 📢 Announcements | Team announcements |
| 💬 Live Chat | Player communication |
| 🔔 Notifications | Important updates |
| 🌍 World Explorer | Interactive 3D globe |
| 🔐 Admin Panel | Complete CMS |
| ⚙️ Settings | Website configuration |

---

# 🔥 Highlights

- ⚡ Dynamic esports platform
- 🎮 Complete player management
- 🏆 Tournament registration
- 🖼️ Gallery management
- 🎥 Gameplay clip management
- 📊 Player dashboard
- 💬 Live chat
- 🔔 Notification system
- 🔐 Admin CMS
- 🌍 Interactive 3D World Explorer
- 📱 Responsive design
- 🔗 Social media integration
- 📲 Premium player share cards
- 🔳 QR-based profile sharing
- ☁️ Cloudinary media uploads
- 🔥 Firebase integration

---

# 📸 Screenshots

Screenshots can be added for:

- Home Page
- Player Profile
- Player Dashboard
- Admin Dashboard
- Player Manager
- Tournament Manager
- Gallery Manager
- Gameplay Clips
- Live Chat
- Game Center
- World Explorer
- Premium Share Card

---

# 🚀 Hosting

The project supports deployment using:

```text
Firebase Hosting
```

Firebase Hosting can be used to deploy the web application and connect it with Firebase services.

---

# 🔒 Security

The platform uses Firebase Authentication and Firestore security rules for protected application data and admin functionality.

Sensitive configuration files and credentials should not be committed to the repository.

---

# 🎯 Project Objective

The main objective of **4 FIRE UNITED** is to provide a complete digital platform for an esports team.

The platform brings together:

- Team management
- Player profiles
- Player dashboards
- Tournament management
- Media management
- Communication
- Notifications
- Game management
- Admin controls

into one unified esports platform.

---

# 🔮 Future Improvements

- Advanced player statistics
- More game integrations
- Advanced player analytics
- Tournament brackets
- Match management
- Improved notification delivery
- More tournament formats
- Advanced admin analytics
- More player customization
- Additional social integrations
- Performance improvements

---

# 👨‍💻 Developer

## Ashok Kumar

GitHub:

[![GitHub](https://img.shields.io/badge/GitHub-Ashok8949-black?logo=github)](https://github.com/Ashok8949)

---

# ⭐ Support

If you like the **4 FIRE UNITED** project, consider giving this repository a ⭐ on GitHub.

---

# 📄 License

This project is created for educational, development and esports community purposes.

---

<p align="center">
  🔥 <strong>4 FIRE UNITED</strong> 🔥
</p>

<p align="center">
  <strong>PLAY • COMPETE • DOMINATE</strong>
</p>
