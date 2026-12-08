const BRAND = "Thrift-Shop";
const STORAGE_KEY = `tl.${BRAND}home`;
const PLACEHOLDER_HUE = { base: 20, spread: 30 };
const CATEGORIES = {
  Clothing: "👕",
  Accessories: "👜",
  Electronics: "🏢",
  Furniture: "🪑",
  Books: "📚",
  "Musical Instruments": "🎸",
};
const CONDITIONS = ["Like new", "Excellent", "Good", "Well loved"];
const ADMIN = { email: "admin@thrift.com", pass: "Admin@123" };
const $ = (selector) => document.querySelector(selector);
const escapeHTML = (value) => {
  const entities = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
};
const formatPrice = (amount) =>
  "Rs. " + Number(amount).toLocaleString("en-IN");
const formatDate = (timestamp) =>
  new Date(timestamp).toLocaleString([], {
    dateStyle: "medium",
    timeStyle: "short",
  });
// Some browsers disable SubtleCrypto for local files, so keep a small fallback.
function sha256Fallback(value) {
  const rotateRight = (number, bits) =>
    (number >>> bits) | (number << (32 - bits));
  const bytes = new TextEncoder().encode(value);
  const roundConstants = [];
  const hash = [
    1779033703, 3144134277, 1013904242, 2773480762,
    1359893119, 2600822924, 528734635, 1541459225,
  ];

  for (let candidate = 2; roundConstants.length < 64; candidate++) {
    let isPrime = true;
    for (let divisor = 2; divisor * divisor <= candidate; divisor++) {
      if (candidate % divisor === 0) {
        isPrime = false;
        break;
      }
    }
    if (isPrime) {
      roundConstants.push(
        ((Math.cbrt(candidate) % 1) * 0x100000000) >>> 0,
      );
    }
  }

  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const paddedBytes = new Uint8Array(paddedLength);
  paddedBytes.set(bytes);
  paddedBytes[bytes.length] = 0x80;
  new DataView(paddedBytes.buffer).setUint32(
    paddedLength - 4,
    bytes.length * 8,
  );

  for (let offset = 0; offset < paddedLength; offset += 64) {
    const block = new DataView(paddedBytes.buffer, offset, 64);
    const words = new Uint32Array(64);

    for (let index = 0; index < 16; index++) {
      words[index] = block.getUint32(index * 4);
    }
    for (let index = 16; index < 64; index++) {
      const previous15 = words[index - 15];
      const previous2 = words[index - 2];
      const sigma0 =
        rotateRight(previous15, 7) ^
        rotateRight(previous15, 18) ^
        (previous15 >>> 3);
      const sigma1 =
        rotateRight(previous2, 17) ^
        rotateRight(previous2, 19) ^
        (previous2 >>> 10);
      words[index] =
        (sigma1 + words[index - 7] + sigma0 + words[index - 16]) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = hash;
    for (let index = 0; index < 64; index++) {
      const sum1 =
        rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temp1 =
        (h + sum1 + choice + roundConstants[index] + words[index]) >>> 0;
      const sum0 =
        rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    hash[0] = (hash[0] + a) >>> 0;
    hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0;
    hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0;
    hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0;
    hash[7] = (hash[7] + h) >>> 0;
  }

  return hash
    .map((number) => number.toString(16).padStart(8, "0"))
    .join("");
}

async function hashPassword(value) {
  if (window.crypto?.subtle) {
    const bytes = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  }
  return sha256Fallback(value);
}
let database;
let currentUser = null;
let view = "browse";
let searchQuery = "";
let explore = false;
let selectedCategories = [];
let authTab = "login";
let adminTab = "reg";
let selectedChatId = null;
let draft = "";
let selectedImages = [];
let openId = null;

try {
  currentUser = JSON.parse(sessionStorage.getItem(STORAGE_KEY + ".me"));
} catch (e) {}

const setCurrentUser = (user) => {
  currentUser = user;
  try {
    sessionStorage.setItem(STORAGE_KEY + ".me", JSON.stringify(user));
  } catch (e) {}
};
const load = () => {
  try {
    const storedData = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (storedData && storedData.users) {
      database = storedData;
      return;
    }
  } catch (e) {}
  database = { users: [], items: [], chats: [], seq: 1 };
};
const save = () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(database));
    return true;
  } catch (e) {
    toast("Storage is full. Use fewer or smaller photos.");
    return false;
  }
};
const nextId = () => database.seq++;
const user = (id) => database.users.find((candidate) => candidate.id == id);
const item = (id) => database.items.find((candidate) => candidate.id == id);
const userName = (id) => user(id)?.name || "Unknown";
const isAdmin = () => currentUser && currentUser.role == "admin";
const currentUserId = () =>
  currentUser && currentUser.role == "user" ? currentUser.id : null;

function toast(message) {
  const toastElement = $("#toast");
  toastElement.textContent = message;
  toastElement.classList.add("on");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => toastElement.classList.remove("on"), 2600);
}

const DEMO_USERS = [
  { name: "Maya", email: "maya@demo.com", phone: "9800000001" },
  { name: "Arun", email: "arun@demo.com", phone: "9800000002" },
];
const DEMO_ITEMS = [
  {
    sellerEmail: "maya@demo.com",
    legacyTitle: "Leather Backpack",
    title: "Canvas Backpack",
    price: 1500,
    category: "Accessories",
    condition: "Good",
    description: "Roomy canvas backpack with sturdy straps and front pockets.",
    image: "image/bag.jpeg",
  },
  {
    sellerEmail: "arun@demo.com",
    legacyTitle: "Vintage Camera",
    title: "Keyboard and Mouse Set",
    price: 3000,
    category: "Electronics",
    condition: "Good",
    description: "Colorful keyboard and mouse set in excellent working condition.",
    image: "image/keyboard%20with%20mouse.jpeg",
  },
  {
    sellerEmail: "maya@demo.com",
    title: "Acoustic Guitar",
    price: 5500,
    category: "Musical Instruments",
    condition: "Good",
    description: "Black acoustic guitar, well cared for and ready to play.",
    image: "image/guitar.jpeg",
  },
  {
    sellerEmail: "arun@demo.com",
    title: "Wireless Mouse",
    price: 1200,
    category: "Electronics",
    condition: "Like new",
    description: "Wireless mouse in great condition.",
    image: "image/wireless%20mouse.jpeg",
  },
];
const demoListingDetails = (demoItem) => ({
  title: demoItem.title,
  price: demoItem.price,
  cat: demoItem.category,
  cond: demoItem.condition,
  desc: demoItem.description,
  imgs: [demoItem.image],
});
const createDemoListing = (sellerId, demoItem) => ({
  id: nextId(),
  sellerId,
  ...demoListingDetails(demoItem),
  status: "active",
  buyerId: null,
  ts: Date.now() - nextId() * 3e5,
});
async function seed() {
  const hash = await hashPassword("Demo@123");
  database.users.push(
    ...DEMO_USERS.map((demoUser) => ({
      id: nextId(),
      ...demoUser,
      dob: "1995-04-12",
      hash,
      status: "approved",
    })),
  );

  for (const demoItem of DEMO_ITEMS) {
    const seller = database.users.find(
      (user) => user.email == demoItem.sellerEmail,
    );
    database.items.push(createDemoListing(seller.id, demoItem));
  }
  save();
}

function syncDemoListing(listing, demoItem) {
  if (listing.status != "active" || listing.buyerId) return false;

  const details = demoListingDetails(demoItem);
  const needsUpdate = Object.entries(details).some(([field, value]) =>
    field == "imgs"
      ? listing.imgs?.[0] != value[0]
      : listing[field] != value,
  );
  if (!needsUpdate) return false;

  Object.assign(listing, details);
  return true;
}

function updateDemoListings() {
  const sellers = new Map(
    DEMO_USERS.map(({ email }) => [
      email,
      database.users.find((user) => user.email == email),
    ]),
  );
  if ([...sellers.values()].some((user) => !user)) return false;

  const demoSellerIds = new Set(
    [...sellers.values()].map((seller) => seller.id),
  );
  let changed = false;

  for (const listing of database.items) {
    const hasNoPhoto =
      !Array.isArray(listing.imgs) || listing.imgs.length == 0;
    if (
      demoSellerIds.has(listing.sellerId) &&
      listing.status == "active" &&
      !listing.buyerId &&
      hasNoPhoto
    ) {
      listing.status = "removed";
      changed = true;
    }
  }

  for (const demoItem of DEMO_ITEMS) {
    const seller = sellers.get(demoItem.sellerEmail);
    if (demoItem.legacyTitle) {
      const legacyListing = database.items.find(
        (listing) =>
          listing.sellerId == seller.id &&
          listing.title == demoItem.legacyTitle,
      );
      if (legacyListing && syncDemoListing(legacyListing, demoItem)) {
        changed = true;
      }
    }

    const currentListings = database.items.filter(
      (listing) =>
        listing.sellerId == seller.id &&
        listing.title == demoItem.title,
    );
    if (currentListings.length == 0) {
      database.items.push(createDemoListing(seller.id, demoItem));
      changed = true;
      continue;
    }

    for (const listing of currentListings) {
      if (syncDemoListing(listing, demoItem)) changed = true;
    }
  }

  return changed;
}
const resizeImage = (file) =>
  new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(
          1,
          640 / Math.max(image.width, image.height),
        );
        const canvas = document.createElement("canvas");
        canvas.width = image.width * scale;
        canvas.height = image.height * scale;
        canvas
          .getContext("2d")
          .drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.7));
      };
      image.onerror = () => resolve(null);
      image.src = reader.result;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });

/* ---------- views ---------- */
const tile = (i) => {
  const { base, spread } = PLACEHOLDER_HUE;
  const hue = base + ((i.id * 37) % spread);
  return `background: linear-gradient(135deg, hsl(${hue} 50% 88%), hsl(${hue} 45% 74%))`;
};
const pic = (item, className = "pic", imageIndex = 0) => {
  const image = item.imgs[imageIndex];
  const content = image
    ? `<img src="${escapeHTML(image)}" alt="${escapeHTML(item.title)}">`
    : CATEGORIES[item.cat] || "🎁";
  const style = image ? "" : ` style="${tile(item)}"`;

  return `<div class="${className}"${style}>${content}</div>`;
};
const card = (item) => {
  const isReserved = item.status == "reserved";
  const badge = isReserved ? '<span class="badge">Sold out</span>' : "";

  return `
    <button class="card${isReserved ? " out" : ""}" data-act="open" data-id="${item.id}">
      ${badge}
      ${pic(item)}
      <div class="in">
        <h3>${escapeHTML(item.title)}</h3>
        <div class="meta">${item.cond} · ${escapeHTML(userName(item.sellerId))}</div>
        <div class="price">${formatPrice(item.price)}</div>
      </div>
    </button>
  `;
};
const live = () =>
  database.items.filter(
    (item) => item.status == "active" || item.status == "reserved",
  );
function drawTop() {
  const roleLinks = isAdmin()
    ? [["admin", "Admin panel"]]
    : currentUserId()
      ? [
          ["inbox", "Inbox"],
          ["mine", "My activity"],
        ]
      : [];
  $("#home-link").setAttribute("aria-current", view == "browse" && !explore);
  $("#explore-link").setAttribute("aria-current", view == "browse" && explore);
  $("#explore-link").hidden = isAdmin();
  $("#sell-link").setAttribute("aria-current", view == "sell");
  $("#sell-link").hidden = isAdmin();
  $("#role-links").innerHTML = roleLinks
    .map(([page, label]) =>
      `<button data-view="${page}" aria-current="${view == page}">${label}</button>`,
    )
    .join("");
  $("#auth-links").hidden = !!currentUser;
  $("#user-links").hidden = !currentUser;
  $("#user-name").textContent = isAdmin() ? "Admin" : userName(currentUser?.id);
  $("#search-bar").hidden = view != "browse" && view != "auth";
  $("#q").value = searchQuery;
}
const matches = () => {
  const searchTerm = searchQuery.toLowerCase();
  return live()
    .filter((item) => {
      const matchesCategory = !selectedCategories.length || selectedCategories.includes(item.cat);
      const searchableText =
        `${item.title} ${item.desc} ${item.cat}`.toLowerCase();

      return matchesCategory && searchableText.includes(searchTerm);
    })
    .sort((first, second) => second.ts - first.ts);
};
const relOf = (items) =>
  live().filter(
    (item) =>
      !items.includes(item) && items.some((other) => other.cat == item.cat),
  );
const bigCard = (item) => {
  const isReserved = item.status == "reserved";
  const badge = isReserved ? '<span class="badge">Sold out</span>' : "";

  return `
    <button class="card${isReserved ? " out" : ""}" data-act="open" data-id="${item.id}">
      ${badge}
      ${pic(item)}
      <div class="in">
        <h3>${escapeHTML(item.title)}</h3>
        <div class="price">${formatPrice(item.price)}</div>
        <div class="meta">${item.cond} condition</div>
      </div>
    </button>
  `;
};
const relBlock = (items, renderCard) =>
  items.length
    ? `<h2 class="sec">Related items</h2><div class="grid bg">${items.map(renderCard).join("")}</div>`
    : "";
function browseHome() {
  const results = matches();
  const isSearching = searchQuery || selectedCategories.length || explore;
  const visibleItems = isSearching ? results : results.slice(0, 4);

  $("#hero").hidden = !!isSearching;
  $("#categories").innerHTML = Object.keys(CATEGORIES)
    .map((category) => `
      <button class="cat" data-act="cat" data-id="${category}" aria-pressed="${selectedCategories.includes(category)}">
        <span>${CATEGORIES[category]}</span>${category}
      </button>
    `)
    .join("");
  $("#results-title").textContent = isSearching ? "Results" : "Recently Listed";
  $("#view-all").hidden = isSearching || results.length <= 6;
  $("#item-grid").innerHTML = visibleItems.map(bigCard).join("");
  $("#empty-results").hidden = visibleItems.length > 0;
  $("#related-items").innerHTML = searchQuery
    ? relBlock(relOf(results), bigCard)
    : "";
}
function auth() {
  const tabButton = (id, label) => `
    <button class="chip" data-act="atab" data-id="${id}" aria-pressed="${authTab == id}">
      ${label}
    </button>
  `;
  const forms = {
    login: `
      <div class="auth-field">
        <label class="sr-only" for="li">Email or phone number</label>
        <input id="li" autocomplete="username" placeholder="Please enter your Phone or Email">
      </div>
      <div class="auth-field password-field">
        <label class="sr-only" for="lp">Password</label>
        <input id="lp" type="password" autocomplete="current-password" placeholder="Please enter your password">
        <button type="button" class="password-toggle" data-act="togglePassword" data-id="lp" aria-controls="lp" aria-pressed="false">Show</button>
      </div>
      <div class="err" id="err"></div>
      <button class="btn auth-submit">Log in</button>
      <p class="meta">Admin? Sign in here with the admin email and password.</p>
    `,
    reg: `
      <label for="re">Email</label>
      <input id="re" type="email">
      <label for="rph">Phone number</label>
      <input id="rph" inputmode="tel">
      <label for="rd">Date of birth</label>
      <input id="rd" type="date">
      <label for="rp">Password</label>
      <div class="password-field">
        <input id="rp" type="password" autocomplete="new-password">
        <button type="button" class="password-toggle" data-act="togglePassword" data-id="rp" aria-controls="rp" aria-pressed="false">Show</button>
      </div>
      <label for="rc">Confirm password</label>
      <div class="password-field">
        <input id="rc" type="password" autocomplete="new-password">
        <button type="button" class="password-toggle" data-act="togglePassword" data-id="rc" aria-controls="rc" aria-pressed="false">Show</button>
      </div>
      <div class="err" id="err"></div>
      <button class="btn auth-submit">Create account</button>
      <p class="meta">An admin must approve your account before you can log in.</p>
    `,
  };
  const heading =
    authTab == "reg" ? "<h2>Create your account</h2>" : "";

  return `
    <div class="box auth">
      <div class="auth-header">
        <div class="tabs">
          ${tabButton("login", "Log in")}
          ${tabButton("reg", "Sign up")}
        </div>
        <button type="button" class="auth-close" data-act="cancelAuth" aria-label="Close">×</button>
      </div>
      ${heading}
      <form id="f-${authTab}">${forms[authTab]}</form>
    </div>
  `;
}

function sell() {
  const photoPreviews = selectedImages
    .map((image, index) => `
      <div class="t" style="background-image:url(${image})">
        <button
          type="button"
          class="btn bad sm"
          style="position:absolute;right:2px;top:2px;padding:0 6px;background:var(--card)"
          data-act="rmimg"
          data-id="${index}"
          aria-label="Remove photo"
        >×</button>
      </div>
    `)
    .join("");
  const categoryOptions = Object.keys(CATEGORIES)
    .map((category) => `<option>${category}</option>`)
    .join("");
  const conditionOptions = CONDITIONS
    .map((condition) => `<option>${condition}</option>`)
    .join("");

  return `
    <div class="box" style="max-width:640px">
      <h2>Post an item</h2>
      <form id="f-sell">
        <label>Photos (up to 4)</label>
        <div class="bar" style="margin:0">
          <label class="btn ghost" style="margin:0;cursor:pointer">
            Choose photos
            <input id="up" type="file" accept="image/*" multiple hidden>
          </label>
          <label class="btn ghost" style="margin:0;cursor:pointer">
            Take a photo
            <input id="cam" type="file" accept="image/*" capture="environment" hidden>
          </label>
        </div>
        <div class="thumbs">${photoPreviews}</div>
        <label for="t">Title</label>
        <input id="t" maxlength="60">
        <div class="two">
          <div>
            <label for="p">Price (Rs.)</label>
            <input id="p" type="number" min="1">
          </div>
          <div>
            <label for="c">Category</label>
            <select id="c">${categoryOptions}</select>
          </div>
        </div>
        <label for="co">Condition</label>
        <select id="co">${conditionOptions}</select>
        <label for="d">Description</label>
        <textarea id="d" rows="3" maxlength="400"></textarea>
        <div class="err" id="err"></div>
        <button class="btn">Post item</button>
      </form>
    </div>
  `;
}

function inbox() {
  const myId = currentUserId();
  const conversations = database.chats
    .filter((chat) => chat.buyerId == myId || chat.sellerId == myId)
    .sort(
      (first, second) =>
        (second.msgs.at(-1)?.ts || 0) - (first.msgs.at(-1)?.ts || 0),
    );

  if (!conversations.length) {
    return '<div class="empty">No conversations yet. Open an item and choose “Chat with seller”.</div>';
  }

  const chat =
    conversations.find((conversation) => conversation.id == selectedChatId) ||
    conversations[0];
  selectedChatId = chat.id;
  const otherUserId =
    chat.buyerId == myId ? chat.sellerId : chat.buyerId;
  const chatItem = item(chat.itemId);
  const threadButtons = conversations
    .map((conversation) => {
      const otherId =
        conversation.buyerId == myId
          ? conversation.sellerId
          : conversation.buyerId;

      return `
        <button data-act="thread" data-id="${conversation.id}" aria-current="${conversation.id == selectedChatId}">
          <strong>${escapeHTML(item(conversation.itemId)?.title)}</strong>
          <br>
          <span class="meta">with ${escapeHTML(userName(otherId))}</span>
        </button>
      `;
    })
    .join("");
  const messages = chat.msgs.length
    ? chat.msgs
        .map(
          (message) => `
            <div class="m${message.from == myId ? " me" : ""}">
              ${escapeHTML(message.text)}
              <small>${formatDate(message.ts)}</small>
            </div>
          `,
        )
        .join("")
    : '<div class="meta">Say hello to start the conversation.</div>';

  return `
    <div class="inbox">
      <div class="threads">${threadButtons}</div>
      <div class="box">
        <h2>${escapeHTML(chatItem?.title)}</h2>
        <p class="meta">
          Private chat with ${escapeHTML(userName(otherUserId))}. Only you two can see it.
        </p>
        <div class="msgs">${messages}</div>
        <form id="f-msg" class="bar" style="margin:0">
          <input id="msg" placeholder="Write a message" maxlength="500" autocomplete="off">
          <button class="btn">Send</button>
        </form>
      </div>
    </div>
  `;
}

const itemStatus = (item) =>
  ({
    active: ["For sale", ""],
    reserved: ["Sold out · awaiting seller", "wait"],
    sold: ["Sold", "ok"],
    removed: ["Removed", "no"],
  })[item.status];
const hrow = (item, who, extra = "") => {
  const [status, statusClass] = itemStatus(item);

  return `
    <div class="row">
      <div class="grow">
        <strong>${escapeHTML(item.title)}</strong>
        <br>
        <span class="meta">${formatPrice(item.price)} · ${who}</span>
      </div>
      <span class="pill ${statusClass}">${status}</span>
      ${extra}
    </div>
  `;
};
function mine() {
  const myId = currentUserId();
  const listingsForSale = database.items
    .filter((item) => item.sellerId == myId && item.status != "removed")
    .sort((first, second) => second.ts - first.ts);
  const purchasedItems = database.items
    .filter((item) => item.buyerId == myId)
    .sort((first, second) => second.ts - first.ts);
  const emptyMessage = (message) => `<div class="empty">${message}</div>`;
  const listingActions = (item) => {
    if (item.status == "reserved") {
      return `
        <button class="btn sm" data-act="confirm" data-id="${item.id}" data-twice>Confirm sold</button>
        <button class="btn ghost sm" data-act="release" data-id="${item.id}">Not sold</button>
      `;
    }
    if (item.status == "active") {
      return `<button class="btn bad sm" data-act="remove" data-id="${item.id}" data-twice>Remove</button>`;
    }
    return "";
  };
  const saleRows = listingsForSale.length
    ? listingsForSale
        .map((item) =>
          hrow(
            item,
            item.buyerId
              ? "buyer: " + escapeHTML(userName(item.buyerId))
              : "no buyer yet",
            listingActions(item),
          ),
        )
        .join("")
    : emptyMessage("You haven’t posted anything yet.");
  const purchaseRows = purchasedItems.length
    ? purchasedItems
        .map((item) =>
          hrow(item, "seller: " + escapeHTML(userName(item.sellerId))),
        )
        .join("")
    : emptyMessage("Items you buy will show here.");

  return `
    <section class="box">
      <h2>Selling</h2>
      ${saleRows}
    </section>
    <section class="box">
      <h2>Buying history</h2>
      ${purchaseRows}
    </section>
  `;
}
function admin() {
  const users = database.users;
  const pendingUsers = users.filter((user) => user.status == "pending");
  const tabButton = (id, label) => `
    <button class="chip" data-act="atab2" data-id="${id}" aria-pressed="${adminTab == id}">
      ${label}
    </button>
  `;
  const table = (headers, rows) => `
    <div class="tbl">
      <table>
        <tr>${headers.map((header) => `<th>${header}</th>`).join("")}</tr>
        ${rows
          .map(
            (row) =>
              `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`,
          )
          .join("")}
      </table>
    </div>
  `;
  let body;

  if (adminTab == "reg") {
    body = pendingUsers.length
      ? pendingUsers
          .map(
            (user) => `
              <div class="row">
                <div class="grow">
                  <strong>${escapeHTML(user.email)}</strong>
                  <br>
                  <span class="meta">${escapeHTML(user.phone)} · born ${escapeHTML(user.dob)}</span>
                </div>
                <button class="btn sm" data-act="approve" data-id="${user.id}">Approve</button>
                <button class="btn bad sm" data-act="reject" data-id="${user.id}" data-twice>Reject</button>
              </div>
            `,
          )
          .join("")
      : '<div class="empty">No registrations waiting.</div>';
  } else if (adminTab == "users") {
    body = table(
      [
        "Name",
        "Email",
        "Phone",
        "Date of birth",
        "Status",
        "Listed",
        "Sold",
        "Bought",
      ],
      users.map((user) => {
        const statusClass = {
          approved: "ok",
          rejected: "no",
          pending: "wait",
        }[user.status] || "wait";

        return [
          escapeHTML(user.name),
          escapeHTML(user.email),
          escapeHTML(user.phone),
          escapeHTML(user.dob),
          `<span class="pill ${statusClass}">${user.status}</span>`,
          database.items.filter((item) => item.sellerId == user.id).length,
          database.items.filter(
            (item) => item.sellerId == user.id && item.status == "sold",
          ).length,
          database.items.filter(
            (item) => item.buyerId == user.id && item.status == "sold",
          ).length,
        ];
      }),
    );
  } else if (adminTab == "tx") {
    const transactions = database.items
      .filter((item) => item.buyerId)
      .sort((first, second) => second.ts - first.ts);
    body = transactions.length
      ? table(
          ["Item", "Price", "Seller", "Buyer", "Status"],
          transactions.map((item) => [
            escapeHTML(item.title),
            formatPrice(item.price),
            escapeHTML(userName(item.sellerId)),
            escapeHTML(userName(item.buyerId)),
            itemStatus(item)[0],
          ]),
        )
      : '<div class="empty">No purchases yet.</div>';
  } else {
    body =
      database.items
        .filter((item) => item.status != "removed")
        .map((item) =>
          hrow(
            item,
            "seller: " + escapeHTML(userName(item.sellerId)),
            `<button class="btn bad sm" data-act="remove" data-id="${item.id}" data-twice>Remove</button>`,
          ),
        )
        .join("") || '<div class="empty">No listings.</div>';
  }

  return `
    <h2 style="margin-bottom:12px">Admin panel</h2>
    <div class="chips">
      ${tabButton("reg", `Registrations (${pendingUsers.length})`)}
      ${tabButton("users", "Users")}
      ${tabButton("tx", "Buying and selling")}
      ${tabButton("items", "Listings")}
    </div>
    <section class="box">${body}</section>
  `;
}
function renderPage() {
  if (view == "auth") return auth();
  if (view == "sell" && currentUserId()) return sell();
  if (view == "inbox" && currentUserId()) return inbox();
  if (view == "mine" && currentUserId()) return mine();
  if (view == "admin" && isAdmin()) return admin();
  return "";
}

function render() {
  const messageInput = $("#msg");
  if (messageInput) draft = messageInput.value;

  const focusedId = document.activeElement?.id;
  $("#year").textContent = new Date().getFullYear();
  drawTop();
  const isHome = view == "browse";
  const dynamicView = $("#dynamic-view");

  $("#home-view").hidden = !isHome && view != "auth";
  dynamicView.hidden = isHome;
  dynamicView.classList.toggle("auth-overlay", view == "auth");

  if (isHome) {
    browseHome();
    dynamicView.innerHTML = "";
  } else {
    dynamicView.innerHTML = renderPage();
  }

  const focusedElement = focusedId && $("#" + focusedId);
  if (focusedElement && (focusedId == "q" || focusedId == "msg")) {
    if (focusedId == "msg") focusedElement.value = draft;
    focusedElement.focus();
    try {
      focusedElement.setSelectionRange(
        focusedElement.value.length,
        focusedElement.value.length,
      );
    } catch (x) {}
  }

  const messages = $(".msgs");
  if (messages) messages.scrollTop = messages.scrollHeight;
}

function openItem(id) {
  const listing = item(id);
  if (!listing) return;

  openId = id;
  const myId = currentUserId();
  const isOwner = listing.sellerId == myId;
  const relatedItems = live()
    .filter((item) => item.id != id && item.cat == listing.cat)
    .slice(0, 3);
  let actionButtons = "";

  if (!currentUser) {
    actionButtons =
      '<button class="btn" data-act="auth">Log in to buy or chat</button>';
  } else if (isAdmin()) {
    actionButtons = `
      <button class="btn bad" data-act="remove" data-id="${id}" data-twice>
        Remove listing
      </button>
    `;
  } else if (isOwner && listing.status == "reserved") {
    actionButtons = `
      <button class="btn" data-act="confirm" data-id="${id}" data-twice>Confirm sold</button>
      <button class="btn ghost" data-act="release" data-id="${id}">Not sold</button>
    `;
  } else if (isOwner) {
    actionButtons = '<span class="meta">This is your listing.</span>';
  } else if (listing.status == "active") {
    actionButtons = `
      <button class="btn ghost" data-act="chat" data-id="${id}">Chat with seller</button>
      <button class="btn" data-act="buy" data-id="${id}" data-twice>Buy this item</button>
    `;
  } else if (listing.buyerId == myId) {
    actionButtons =
      '<span class="meta">You reserved this. The seller will confirm the sale.</span>';
  } else {
    actionButtons = '<span class="pill">Sold out</span>';
  }

  const thumbnails = listing.imgs
    .map(
      (image, index) => `
        <div
          class="t"
          data-act="pic"
          data-id="${index}"
          style="background-image:url(${image})"
        ></div>
      `,
    )
    .join("");
  const relatedContent = relatedItems.length
    ? `
        <h3 style="margin:16px 0 8px">Related items</h3>
        <div class="grid" style="grid-template-columns:repeat(3,1fr)">
          ${relatedItems.map(card).join("")}
        </div>
      `
    : "";

  $("#dlg").innerHTML = `
    ${pic(listing, "big")}
    <div class="thumbs">${thumbnails}</div>
    <h2 style="margin-top:12px">${escapeHTML(listing.title)}</h2>
    <div class="price">${formatPrice(listing.price)}</div>
    <p class="meta">
      ${listing.cat} · ${listing.cond} · Seller ${escapeHTML(userName(listing.sellerId))}
      · ${itemStatus(listing)[0]}
    </p>
    <p>${escapeHTML(listing.desc)}</p>
    <div class="actions">
      <button class="btn ghost" data-act="close">Close</button>
      ${actionButtons}
    </div>
    ${relatedContent}
  `;
  if (!$("#dlg").open) $("#dlg").showModal();
  $("#dlg").scrollTop = 0;
}

const refresh = () => {
  render();
  if ($("#dlg").open && openId) openItem(openId);
};

/* ---------- actions ---------- */
const actions = {
  auth(id) {
    $("#dlg").close();
    authTab = id == "reg" ? "reg" : "login";
    view = "auth";
    render();
  },
  cancelAuth() {
    view = "browse";
    render();
  },
  atab(id) {
    authTab = id;
    render();
  },
  togglePassword(id) {
    const password = $(`#${id}`);
    const toggle = document.querySelector(
      `[data-act="togglePassword"][data-id="${id}"]`,
    );
    const isVisible = password.type == "password";

    password.type = isVisible ? "text" : "password";
    toggle.textContent = isVisible ? "Hide" : "Show";
    toggle.setAttribute("aria-label", `${isVisible ? "Hide" : "Show"} password`);
    toggle.setAttribute("aria-pressed", isVisible);
  },
  atab2(id) {
    adminTab = id;
    render();
  },
  cat(category) {
    const alreadySelected =
      selectedCategories.length == 1 && selectedCategories[0] == category;
    selectedCategories = alreadySelected ? [] : [category];
    explore = true;
    render();
  },
  all() {
    explore = true;
    render();
  },
  sellgo() {
    authTab = "login";
    view = currentUser ? "sell" : "auth";
    render();
  },
  thread(chatId) {
    selectedChatId = Number(chatId);
    render();
  },
  close() {
    $("#dlg").close();
  },
  open(id) {
    openItem(id);
  },
  pic(imageIndex) {
    const listing = item(openId);
    $("#dlg .big img").src = listing.imgs[imageIndex];
  },
  logout() {
    setCurrentUser(null);
    view = "browse";
    render();
  },
  rmimg(imageIndex) {
    selectedImages.splice(Number(imageIndex), 1);
    render();
  },
  buy(id) {
    const listing = item(id);
    if (listing.status != "active") {
      return toast("Someone just reserved this item.");
    }
    listing.status = "reserved";
    listing.buyerId = currentUserId();
    save();
    toast("Reserved. The item now shows as sold out until the seller confirms.");
    refresh();
  },
  confirm(id) {
    const listing = item(id);
    listing.status = "sold";
    listing.soldAt = Date.now();
    save();
    toast("Sale confirmed. The item is moved to history.");
    $("#dlg").close();
    refresh();
  },
  release(id) {
    const listing = item(id);
    listing.status = "active";
    listing.buyerId = null;
    save();
    toast("Item is for sale again.");
    refresh();
  },
  remove(id) {
    item(id).status = "removed";
    save();
    toast("Listing removed.");
    $("#dlg").close();
    refresh();
  },
  approve(id) {
    user(id).status = "approved";
    save();
    toast("User approved.");
    render();
  },
  reject(id) {
    user(id).status = "rejected";
    save();
    toast("User rejected.");
    render();
  },
  chat(id) {
    const listing = item(id);
    const myId = currentUserId();
    let chat = database.chats.find(
      (conversation) =>
        conversation.itemId == listing.id && conversation.buyerId == myId,
    );
    if (!chat) {
      chat = {
        id: nextId(),
        itemId: listing.id,
        buyerId: myId,
        sellerId: listing.sellerId,
        msgs: [],
      };
      database.chats.push(chat);
      save();
    }
    selectedChatId = chat.id;
    view = "inbox";
    $("#dlg").close();
    render();
  },
};
function changeView(page) {
  if (page == "explore") {
    view = "browse";
    explore = true;
    return;
  }

  view = page;
  if (page == "browse") {
    explore = false;
    searchQuery = "";
    selectedCategories = [];
  }
  if (page == "sell" && !currentUser) {
    authTab = "login";
    view = "auth";
  }
}

function armConfirmation(button) {
  if (!button.hasAttribute("data-twice") || button.dataset.armed) {
    return false;
  }

  button.dataset.armed = "true";
  button.dataset.originalText = button.textContent;
  button.textContent = "Tap again to confirm";
  setTimeout(() => {
    if (!button.isConnected) return;
    delete button.dataset.armed;
    button.textContent = button.dataset.originalText;
  }, 3000);
  return true;
}

document.addEventListener("click", (event) => {
  const viewButton = event.target.closest("[data-view]");
  if (viewButton) {
    changeView(viewButton.dataset.view);
    render();
    return;
  }

  const actionButton = event.target.closest("[data-act]");
  if (!actionButton) return;

  const action = actions[actionButton.dataset.act];
  if (!action || armConfirmation(actionButton)) return;
  action(actionButton.dataset.id);
});

document.addEventListener("input", (event) => {
  if (event.target.id != "q") return;
  searchQuery = event.target.value;
  render();
});

document.addEventListener("change", async (event) => {
  if (event.target.id != "up" && event.target.id != "cam") return;

  for (const file of event.target.files) {
    if (selectedImages.length >= 4) {
      toast("Up to 4 photos.");
      break;
    }
    const resizedImage = await resizeImage(file);
    if (resizedImage) selectedImages.push(resizedImage);
  }
  render();
});

const inputValue = (selector) => $(selector).value.trim();
function showError(message) {
  const errorElement = $("#err");
  if (errorElement) errorElement.textContent = message;
  return false;
}

async function handleLogin() {
  const loginInput = inputValue("#li");
  const email = loginInput.toLowerCase();
  const password = $("#lp").value;

  if (email == ADMIN.email) {
    if (password !== ADMIN.pass) {
      return showError("Incorrect email or password.");
    }
    setCurrentUser({ role: "admin" });
    view = "admin";
    render();
    toast("Welcome, admin.");
    return;
  }

  const user = database.users.find(
    (account) => account.email == email || account.phone == loginInput,
  );
  if (!user || user.hash !== (await hashPassword(password))) {
    return showError("Incorrect email/phone or password.");
  }
  if (user.status == "pending") {
    return showError("Your registration is waiting for admin approval.");
  }
  if (user.status == "rejected") {
    return showError("Your registration was rejected by the admin.");
  }

  setCurrentUser({ role: "user", id: user.id });
  view = "browse";
  render();
  toast("Welcome back, " + user.name);
}

async function handleRegistration() {
  const email = inputValue("#re").toLowerCase();
  const phone = inputValue("#rph");
  const dateOfBirth = $("#rd").value;
  const password = $("#rp").value;

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return showError("Enter a valid email address.");
  }
  if (!/^\+?\d{7,15}$/.test(phone)) {
    return showError("Phone must have 7-15 digits.");
  }
  if (!dateOfBirth || new Date(dateOfBirth) >= new Date()) {
    return showError("Enter your date of birth.");
  }
  if (password.length < 6) {
    return showError("Password must be at least 6 characters.");
  }
  if (password !== $("#rc").value) {
    return showError("Passwords do not match.");
  }
  if (email == ADMIN.email) {
    return showError("This email is reserved for the admin account.");
  }
  if (database.users.some((user) => user.email == email || user.phone == phone)) {
    return showError("This email or phone is already registered.");
  }

  const name = email.split("@")[0];
  database.users.push({
    id: nextId(),
    name: name[0].toUpperCase() + name.slice(1),
    email,
    phone,
    dob: dateOfBirth,
    hash: await hashPassword(password),
    status: "pending",
  });

  if (save()) {
    authTab = "login";
    render();
    toast("Registered. Wait for the admin to approve your account.");
  }
}

function handleSell() {
  const title = inputValue("#t");
  const price = Number($("#p").value);

  if (!selectedImages.length) return showError("Add at least one photo.");
  if (!title) return showError("Add a title.");
  if (!(price > 0)) return showError("Enter a price.");

  database.items.push({
    id: nextId(),
    sellerId: currentUserId(),
    title,
    price,
    cat: $("#c").value,
    cond: $("#co").value,
    desc: inputValue("#d") || "No description.",
    imgs: selectedImages,
    status: "active",
    buyerId: null,
    ts: Date.now(),
  });

  if (!save()) {
    database.items.pop();
    return;
  }
  selectedImages = [];
  view = "mine";
  render();
  toast("Posted. Your item is live.");
}

function handleMessage() {
  const message = inputValue("#msg");
  if (!message) return;

  const chat = database.chats.find(
    (conversation) => conversation.id == selectedChatId,
  );
  chat.msgs.push({
    from: currentUserId(),
    text: message,
    ts: Date.now(),
  });
  draft = "";
  $("#msg").value = "";
  save();
  render();
}

const submitHandlers = {
  "f-login": handleLogin,
  "f-reg": handleRegistration,
  "f-sell": handleSell,
  "f-msg": handleMessage,
};
document.addEventListener("submit", async (event) => {
  event.preventDefault();
  const handler = submitHandlers[event.target.id];
  if (handler) await handler();
});
addEventListener("storage", (event) => {
  if (event.key != STORAGE_KEY) return;

  load();
  if (currentUser && currentUserId() && !user(currentUser.id)) {
    setCurrentUser(null);
  }
  if (view != "sell" && view != "auth") refresh();
});

async function initializeApp() {
  load();
  if (!database.users.length) {
    await seed();
  } else if (updateDemoListings()) {
    save();
  }
  render();
}

initializeApp();
