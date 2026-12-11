# FixIt — PostgreSQL Guide (Beginners ke liye, Roman Urdu mein)

Ye guide aapko step-by-step batayegi ke FixIt project mein database ab
**PostgreSQL (Postgres)** kaise kaam karta hai. Is mein MongoDB ka kuch bhi
nahi raha — sab kuch Postgres pe shift ho gaya hai.

---

## 1. Pehle samajh lein: Postgres kya hai?

**PostgreSQL** ek **relational database** hai. Iska matlab: data **tables**
mein save hota hai — bilkul Excel ki sheet ki tarah.

- **Table** = ek sheet (jaise `users` table, `complaints` table)
- **Row** = sheet ki ek line (ek user, ya ek complaint)
- **Column** = sheet ka ek khana (jaise `email`, `title`, `status`)
- **SQL** = wo language jis se aap database se baat karte hain
  (jaise `SELECT * FROM users;` ka matlab hai "users table ki saari rows dikhao")

### MongoDB se farq kya hai?

| Cheez | MongoDB (pehle) | PostgreSQL (ab) |
| --- | --- | --- |
| Data kahan save hota hai? | **Collections** mein, **documents** (JSON jaisi files) ki shakal mein | **Tables** mein, **rows** ki shakal mein |
| Structure | Har document alag shape ka ho sakta hai (flexible) | Har table ka fixed structure hota hai — column aur unka type pehle se tay hota hai (sakht, lekin safe) |
| ID | ObjectId (jaise `507f1f77bcf86cd799439011`) | UUID (jaise `a1b2c3d4-...`) |
| Link karna | `ref: 'User'` likh kar | **Foreign Key** se — ek table ki row doosri table ki row se jurti hai |
| Query language | JavaScript jaisi queries (`User.find(...)`) | **SQL** (`SELECT ... FROM users WHERE ...`) |
| Rules | Code (Mongoose schema) mein hoti theen | Database ke andar hoti hain (CHECK, UNIQUE, FOREIGN KEY) — galat data database mein ja hi nahi sakta |

**Aasan misal:** MongoDB mein complaint ek kagaz ka tukda tha jis pe kuch
bhi likha ho sakta tha. Postgres mein complaint ek form hai jis mein
pehle se khane bane hue hain — title, description, status — aur status
sirf wohi values le sakta hai jo form mein likhi hain
(`pending`, `approved`, `assigned`, `in-progress`, `resolved`, `rejected`).

### pgAdmin kya hai?

**pgAdmin database NAHI hai. Ye sirf ek tool hai — Postgres ko dekhne aur
chalane ke liye.**

- **PostgreSQL** = asal database (engine) — ye data save karta hai.
- **pgAdmin** = uska **dashboard / GUI** — is se aap tables dekh sakte
  hain, data check kar sakte hain, aur SQL chala sakte hain, bina command
  line ke.

Misal: Postgres ek bank ka vault hai, pgAdmin us vault ka darwaza aur
khidki hai — darwaza kholne se vault nahi banta, vault pehle se hona chahiye.

---

## 2. Apne computer pe Postgres + pgAdmin install karna

### Windows

1. https://www.postgresql.org/download/windows/ pe jayein.
2. **EDB installer** download karein (PostgreSQL 16 ya 17).
3. Install karte waqt:
   - **Password set karein** — ye `postgres` user ka password hoga. Isay
     yaad rakhein, ye baar baar kaam aayega.
   - **Port 5432** rehne dein (default).
   - **pgAdmin** ka tick laga rehne dein — ye saath install ho jata hai.
4. Install hone ke baad computer pe **PostgreSQL service** khud chalegi.

### Mac

1. https://postgresapp.com/ se **Postgres.app** download karein
   (ya `brew install postgresql@16`).
2. pgAdmin alag se: https://www.pgadmin.org/download/ se download karein.

### Linux (Ubuntu)

```bash
sudo apt update
sudo apt install postgresql postgresql-contrib pgadmin4
sudo service postgresql start
```

---

## 3. Database banana (`fixit_db`)

### pgAdmin se (asan tareeqa)

1. **pgAdmin kholein.** Pehli baar master password maangega — koi bhi
   password rakh lein (ye sirf pgAdmin ka password hai).
2. Left side pe **Servers → PostgreSQL 16** pe click karein.
   - Password maange to wo password dein jo install karte waqt rakha tha.
3. **Databases** pe right-click karein → **Create → Database**.
4. **Database** naam likhein: `fixit_db`
5. **Save** dabayein. Bas! Database ban gayi.

### Command line se (alternative)

```bash
psql -U postgres -c "CREATE DATABASE fixit_db;"
```

### User banana (optional, lekin behtar tareeqa)

Asal project mein `postgres` superuser se connect karna achi practice
nahi hai. Apna user banayein:

pgAdmin mein **Login/Group Roles** pe right-click → **Create → Login/Group Role**:
- **Name:** `fixit_user`
- **Password:** koi strong password (yaad rakhein!)
- **Privileges** tab mein **Can login** ON karein.

Phir `fixit_db` pe right-click → **Properties → Security** mein is user
ko add karein, ya SQL chalakein:

```sql
CREATE USER fixit_user WITH PASSWORD 'aapka-password';
GRANT ALL PRIVILEGES ON DATABASE fixit_db TO fixit_user;
```

---

## 4. pgAdmin se connect karna

pgAdmin mein server add karte waqt ye values bharte hain:

| Field | Value |
| --- | --- |
| **Host name / address** | `localhost` (matlab database isi computer pe hai) |
| **Port** | `5432` (Postgres ka default port) |
| **Maintenance database** | `postgres` |
| **Username** | `postgres` (ya `fixit_user`, jo banaya ho) |
| **Password** | install karte waqt wala password |
| **Save password** | tick kar dein taake baar baar na maange |

Connect hone ke baad: **Servers → PostgreSQL → Databases → fixit_db →
Schemas → public → Tables** mein jaake tables dekh sakte hain.

---

## 5. Tables banana — `schema.sql` chalana

Tables banane ke liye project mein pehle se file mojood hai:
**`backend/db/schema.sql`**

### pgAdmin se

1. `fixit_db` pe click karein.
2. Upar **Tools → Query Tool** kholein.
3. Query Tool mein **Open File** (folder icon) se `backend/db/schema.sql`
   kholein.
4. **Execute** (▶ button ya F5) dabayein.
5. Neeche "Query returned successfully" likha aayega.

### Command line se

```bash
# Project folder mein:
npm run db:setup
```

Yehi command `schema.sql` ko aapke `DATABASE_URL` pe chalati hai.
Dobara chalana safe hai — tables pehle se hon to wo dobara nahi banti.

### Tables check karna

pgAdmin mein **Tables** khol kar dekh lein — ye 4 tables honi chahiye:

| Table | Kya save hota hai? |
| --- | --- |
| `users` | Saare users — naam, email, password (hash), role, department, phone, Student ID (sirf students) ya Staff ID (sirf technician/manager) |
| `complaints` | Saari complaints — title, description, category, location, priority, status |
| `feedback` | Complaints pe diya gaya feedback — rating (1–5), comments, suggestion |
| `notifications` | Users ko jaane wali notifications — type, title, message, parhi hui ya nahi |

Kisi table pe right-click → **View/Edit Data → All Rows** se uska data
dekh sakte hain.

---

## 6. `.env` file set karna

Project folder mein `.env.example` hai. Usay copy karke `.env` banayein:

```bash
cp .env.example .env
```

Phir `.env` mein ye values bhar dein:

```ini
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173

# Database ka connection — yahi ek line sab kuch batati hai:
DATABASE_URL=postgresql://fixit_user:AAPKA_PASSWORD@localhost:5432/fixit_db

JWT_SECRET=koi-lambi-random-string-yahan-likhein
JWT_EXPIRES_IN=7d

EMAIL_USER=aapki-email@gmail.com
EMAIL_APP_PASSWORD=aapka-gmail-app-password
```

**DATABASE_URL ka matlab:**
`postgresql://` (Postgres hai) + `fixit_user` (username) + `:` + password +
`@localhost` (isi computer pe) + `:5432` (port) + `/fixit_db` (database ka naam).

**Zaroori warning:** `.env` mein asal passwords hote hain. Ise **kabhi
GitHub pe ya zip mein share na karein.** Ye file `.gitignore` mein hai,
is liye git isay upload nahi karega.

### Admin account kaise banayein?

Register karne se hamesha **user** (student) role banta hai — Student ID
zaroori hai. Koi bhi register karke admin / technician / manager **nahi**
ban sakta.

**Pehla admin banane ke liye** — `.env` mein apni admin details likhein:

```ini
ADMIN_EMAIL=waleed03149763195@gmail.com
ADMIN_PASSWORD=koi-lambi-random-password
ADMIN_FULL_NAME=Aapka Naam
```

Phir terminal mein chalaye:

```bash
npm run seed:admin
```

Ye script sirf tab admin banati hai jab koi admin pehle se na ho. Password
code mein kahin hardcoded nahi hai — sirf aapke `.env` se aata hai.

**Technician aur Manager kaise banayein?** Admin portal mein sign in karke
admin hi unke account banata hai (API: `POST /api/rbac/users`):
- **Technician** ko **Technician ID** milti hai (jaise `TECH-101`).
- **Manager** ko **Employee ID** milti hai (jaise `EMP-201`).
- Dono ki koi **Student ID nahi** hoti — technician aur manager students
  nahi hote, wo staff hote hain. Admin unhe banate waqt hi verify kar deta
  hai.

Login page pe 4 portal buttons hain (User / Admin / Technician / Manager) —
wo sirf button ka label badalte hain. Aap kis dashboard pe jayenge, ye
hamesha database mein save aapke **asal role** se decide hota hai. Agar
aapke paas Manager account nahi hai aur aap Manager portal se login karne
ki koshish karein, to saaf error aayega — aap chup-chaap User dashboard pe
nahi bhej diye jayenge.

---

## 7. Project chalana

Do terminal (command prompt) khol kar, dono mein project folder mein jayein:

**Terminal 1 — Backend (API):**

```bash
npm run server
```

Aapko ye dikhega:

```
[FixIt DB] Connected to PostgreSQL (fixit_db) at ...
[FixIt API] Server listening on http://localhost:5000
```

**Terminal 2 — Frontend (website):**

```bash
npm run dev
```

Phir browser mein kholein: **http://localhost:5173**

Backend theek hai ya nahi, ye check karne ke liye browser mein kholein:
**http://localhost:5000/api/health**

Agar ye dikhe to sab theek hai:

```json
{ "success": true, "message": "FixIt backend server is running",
  "database": { "state": "connected", "name": "fixit_db" } }
```

### Agar error aaye to

| Error / masla | Matlab aur hal |
| --- | --- |
| `Could not reach PostgreSQL` | Postgres service nahi chal rahi. Windows mein Services mein jaake PostgreSQL start karein, ya computer restart karein. |
| `password authentication failed` | `.env` mein password galat hai. pgAdmin mein jo password kaam karta hai, wahi `.env` mein likhein. |
| `database "fixit_db" does not exist` | Database bani nahi. Section 3 dobara karein. |
| `relation "users" does not exist` | Tables nahi bani. Section 5 mein `schema.sql` chalayein. |
| Frontend khulta hai lekin login nahi hota | Backend terminal check karein — kya `npm run server` chal raha hai? Aur browser ke console mein error dekhein. |
| `JWT_SECRET` / `Authentication service is not configured` | `.env` mein `JWT_SECRET` khali hai. Koi lambi random string likhein. |

---

## 8. MongoDB se Postgres — kya kya badla? (cheat sheet)

| Pehle (MongoDB) | Ab (PostgreSQL) |
| --- | --- |
| `MONGO_URI` | `DATABASE_URL` |
| `mongoose` package | `pg` package |
| Collection `users` | Table `users` |
| Collection `complaints` | Table `complaints` |
| Collection `feedback` | Table `feedback` |
| Collection `notifications` | Table `notifications` |
| `User.find({ role: 'admin' })` | `SELECT * FROM users WHERE role = 'admin'` |
| `Complaint.findById(id)` | `SELECT ... FROM complaints WHERE id = $1` |
| `new User({...}).save()` | `INSERT INTO users (...) VALUES ($1, $2, ...)` |
| `complaint.status = 'resolved'` + `save()` | `UPDATE complaints SET status = 'resolved' WHERE id = $1` |
| `populate('createdBy')` | `LEFT JOIN users ...` (SQL join) |
| ObjectId | UUID |
| `timestamps: true` | `created_at` / `updated_at` + trigger |

Aapko SQL likhne ki zaroorat nahi — code mein sab kuch pehle se likha hai.
Ye table sirf samajhne ke liye hai ke andar kya ho raha hai.

---

## 9. Aam SQL commands (pgAdmin ke Query Tool ke liye)

```sql
-- Saare users dekhein
SELECT id, full_name, email, role, department FROM users;

-- Saari complaints dekhein (nayi pehle)
SELECT title, status, priority, created_at FROM complaints ORDER BY created_at DESC;

-- Sirf pending complaints
SELECT * FROM complaints WHERE status = 'pending';

-- Ek user ki complaints
SELECT * FROM complaints WHERE created_by = 'USER-KI-ID-YAHAN';

-- Average rating
SELECT AVG(rating) FROM feedback;

-- Kis technician ko kitne kaam mile?
SELECT assigned_technician, COUNT(*) FROM complaints
WHERE assigned_technician IS NOT NULL GROUP BY assigned_technician;
```

**Note:** SQL mein likhne se data delete bhi ho sakta hai (`DELETE FROM ...`),
is liye pehle `SELECT` se check karein, phir koi change karein.

---

## 10. Files ka naya structure (mukhtasar)

```
backend/
  server.js              Backend start hota hai yahan se
  config/db.js           Postgres connection (pg Pool)
  config/mailer.js       Gmail se password reset email
  controllers/           Har API ka logic (auth, complaint, ...)
  middleware/            JWT check + role check, error handling
  models/                Database wale functions (SQL queries)
  routes/                API ke raste (/api/auth, /api/complaints, ...)
  db/schema.sql          Saari tables banane wali file
  tests/                 Tests (npm test)
src/                     Frontend (React)
  pages/                 Har screen (Login, Dashboard, ...)
  components/            Shared parts (Navbar, Footer, ...)
  services/              Backend se baat karne wale functions
```

Mazeed detail ke liye `README.md` dekhein.
