const { TURN_URL, TURN_USER, TURN_PASS } = window.APP_CONFIG;

const socket = io("http://localhost:3000");
const room = "sala1";

let pc;
let localStream;
let remoteId;

const joinBtn = document.getElementById("join");
const nickInput = document.getElementById("nick");
const loader = document.getElementById("loader");
const usersList = document.getElementById("users");
const joinSection = document.getElementById("joinSection");
const roomSection = document.getElementById("roomSection");
const disconnectBtn = document.getElementById("disconnect");

function renderUsers(users) {
  usersList.innerHTML = "";
  Object.values(users).forEach((u) => {
    const li = document.createElement("li");
    li.className =
      "bg-zinc-700 px-3 py-2 rounded flex items-center justify-between";

    li.innerHTML = `
      <span>${u.nickname}</span>
      <span class="text-xs text-green-400">● online</span>
    `;

    usersList.appendChild(li);
  });
}
async function startWebRTC() {
  localStream = await navigator.mediaDevices.getUserMedia({ audio: true });

  pc = new RTCPeerConnection({
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      {
        urls: TURN_URL,
        username: TURN_USER,
        credential: TURN_PASS,
      },
    ],
  });

  localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));

  pc.ontrack = (e) => {
    const audio = document.createElement("audio");
    audio.srcObject = e.streams[0];
    audio.autoplay = true;
  };

  pc.onicecandidate = (e) => {
    if (e.candidate && remoteId) {
      socket.emit("signal", {
        to: remoteId,
        data: { candidate: e.candidate },
      });
    }
  };
}

socket.on("user-list", (users) => {
  renderUsers(users);
  loader.classList.add("hidden");
  joinSection.classList.add("hidden");
  roomSection.classList.remove("hidden");
});

socket.on("user-joined", (user) => {
  remoteId = user.id;
  createOffer(user.id);
});

socket.on("signal", async ({ from, data }) => {
  remoteId = from;

  if (data.sdp) {
    await pc.setRemoteDescription(data.sdp);

    if (data.sdp.type === "offer") {
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit("signal", {
        to: from,
        data: { sdp: pc.localDescription },
      });
    }
  }

  if (data.candidate) {
    await pc.addIceCandidate(data.candidate);
  }
});

async function createOffer(id) {
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);

  socket.emit("signal", {
    to: id,
    data: { sdp: pc.localDescription },
  });
}

function cleanup() {
  if (pc) pc.close();
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
  }

  pc = null;
  remoteId = null;
}

joinBtn.onclick = async () => {
  const nickname = nickInput.value.trim();
  if (!nickname) return;

  loader.classList.remove("hidden");
  await startWebRTC();

  socket.emit("join", { room, nickname });
};

disconnectBtn.onclick = async () => {
  socket.emit("leave", room);

  cleanup();

  joinSection.classList.remove("hidden");
  roomSection.classList.add("hidden");
  usersList.innerHTML = "";
};
