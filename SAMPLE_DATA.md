# Sample data model description

Firestore collections:
- users/{uid}: { name, email, phone, aadhaar, createdAt }
- documents/{docId}: { title, category, ownerUid, ownerId, storagePath, mimeType, sharedWith: [aadhaar,...], createdAt }
- logs/{id}: { userId, action, details, ts }

Storage:
- docs/<timestamp>_<filename> or .enc for encrypted files
