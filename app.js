const fields = {
  origin: {
    input: document.querySelector("#origin-input"),
    button: document.querySelector('[data-search="origin"]'),
    results: document.querySelector("#origin-results"),
    status: document.querySelector("#origin-status"),
  },
  destination: {
    input: document.querySelector("#destination-input"),
    button: document.querySelector('[data-search="destination"]'),
    results: document.querySelector("#destination-results"),
    status: document.querySelector("#destination-status"),
  },
};

const routeForm = document.querySelector("#route-form");
const routeButton = document.querySelector("#route-button");
const formMessage = document.querySelector("#form-message");
const distanceCard = document.querySelector("#distance-card");
const distanceValue = document.querySelector("#distance-value");
const mapLink = document.querySelector("#map-link");
const map = L.map("map", { scrollWheelZoom: false }).setView([36.5, 127.8], 7);
const routeLayer = L.featureGroup().addTo(map);
const selectedPlaces = { origin: null, destination: null };
const searchControllers = { origin: null, destination: null };
let routeController = null;
let lastGeocodeRequest = 0;
let geocodeQueue = Promise.resolve();

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);

function showMessage(message, isError) {
  formMessage.textContent = message;
  formMessage.classList.toggle("error", Boolean(isError));
}

function wait(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function nominatimSearch(url, signal) {
  const request = geocodeQueue.then(async () => {
    const remaining = Math.max(0, 1100 - (Date.now() - lastGeocodeRequest));
    if (remaining > 0) await wait(remaining);
    if (signal.aborted) throw new DOMException("검색이 취소되었습니다.", "AbortError");
    lastGeocodeRequest = Date.now();

    const response = await fetch(url, {
      headers: { "Accept-Language": "ko" },
      signal,
    });
    if (!response.ok) throw new Error("장소 검색에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    return response.json();
  });
  geocodeQueue = request.catch(() => {});
  return request;
}

function clearRoute() {
  routeLayer.clearLayers();
  distanceCard.hidden = true;
}

function selectPlace(role, place) {
  selectedPlaces[role] = {
    name: place.display_name,
    lat: Number(place.lat),
    lon: Number(place.lon),
  };
  fields[role].input.value = place.display_name.split(",")[0];
  fields[role].status.textContent = `선택됨: ${place.display_name}`;
  fields[role].results.replaceChildren();
  clearRoute();
  showMessage("", false);
}

function renderResults(role, places) {
  const results = fields[role].results;
  results.replaceChildren();
  if (!places.length) {
    fields[role].status.textContent = "검색 결과가 없습니다. 다른 이름으로 검색해 보세요.";
    return;
  }

  fields[role].status.textContent = "검색 결과에서 정확한 장소를 선택해 주세요.";
  for (const place of places) {
    const option = document.createElement("button");
    option.type = "button";
    option.className = "result-option";

    const name = document.createElement("span");
    name.className = "result-name";
    name.textContent = place.display_name.split(",")[0];

    const address = document.createElement("span");
    address.className = "result-address";
    address.textContent = place.display_name;

    option.append(name, address);
    option.addEventListener("click", () => selectPlace(role, place));
    results.append(option);
  }
}

async function searchPlace(role) {
  const field = fields[role];
  const query = field.input.value.trim();
  if (!query) {
    field.status.textContent = "장소 이름을 입력해 주세요.";
    field.input.focus();
    return;
  }

  if (searchControllers[role]) searchControllers[role].abort();
  const controller = new AbortController();
  searchControllers[role] = controller;
  field.button.disabled = true;
  field.status.textContent = "장소를 검색하고 있습니다...";
  field.results.replaceChildren();
  showMessage("", false);

  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "5",
    addressdetails: "1",
  });

  try {
    const places = await nominatimSearch(
      `https://nominatim.openstreetmap.org/search?${params.toString()}`,
      controller.signal,
    );
    if (searchControllers[role] !== controller) return;
    renderResults(role, places);
  } catch (error) {
    if (error.name === "AbortError") return;
    field.status.textContent = "";
    showMessage(error.message || "장소 검색 중 오류가 발생했습니다.", true);
  } finally {
    if (searchControllers[role] === controller) {
      field.button.disabled = false;
      searchControllers[role] = null;
    }
  }
}

for (const [role, field] of Object.entries(fields)) {
  field.button.addEventListener("click", () => searchPlace(role));
  field.input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      searchPlace(role);
    }
  });
  field.input.addEventListener("input", () => {
    if (searchControllers[role]) searchControllers[role].abort();
    if (routeController) routeController.abort();
    selectedPlaces[role] = null;
    field.status.textContent = "";
    field.results.replaceChildren();
    clearRoute();
  });
}

function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters).toLocaleString("ko-KR")} m`;
  const kilometers = meters / 1000;
  return `${kilometers.toLocaleString("ko-KR", {
    minimumFractionDigits: kilometers < 10 ? 1 : 0,
    maximumFractionDigits: 1,
  })} km`;
}

async function findRoute() {
  const origin = selectedPlaces.origin;
  const destination = selectedPlaces.destination;
  if (!origin || !destination) {
    showMessage("출발지와 도착지를 각각 검색한 뒤 결과에서 선택해 주세요.", true);
    return;
  }

  if (routeController) routeController.abort();
  routeController = new AbortController();
  routeButton.disabled = true;
  showMessage("자동차 경로를 찾고 있습니다...", false);
  clearRoute();

  const coordinates = `${origin.lon},${origin.lat};${destination.lon},${destination.lat}`;
  const params = new URLSearchParams({
    overview: "full",
    geometries: "geojson",
    steps: "false",
  });

  try {
    const response = await fetch(
      `https://router.project-osrm.org/route/v1/driving/${coordinates}?${params.toString()}`,
      { signal: routeController.signal },
    );
    if (!response.ok) throw new Error("경로를 찾을 수 없습니다. 잠시 후 다시 시도해 주세요.");

    const data = await response.json();
    if (data.code !== "Ok" || !data.routes || !data.routes.length) {
      throw new Error("두 장소 사이의 자동차 경로를 찾을 수 없습니다.");
    }

    const route = data.routes[0];
    const routeLine = L.geoJSON(route.geometry, {
      style: { color: "#087f82", weight: 5, opacity: 0.85 },
    }).addTo(routeLayer);
    L.marker([origin.lat, origin.lon])
      .bindPopup(`<strong>출발</strong><br>${escapeHtml(origin.name)}`)
      .addTo(routeLayer);
    L.marker([destination.lat, destination.lon])
      .bindPopup(`<strong>도착</strong><br>${escapeHtml(destination.name)}`)
      .addTo(routeLayer);
    map.fitBounds(routeLine.getBounds(), { padding: [35, 35] });

    distanceValue.textContent = formatDistance(route.distance);
    mapLink.href = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(
      `${origin.lat},${origin.lon};${destination.lat},${destination.lon}`,
    )}`;
    distanceCard.hidden = false;
    showMessage("", false);
  } catch (error) {
    if (error.name !== "AbortError") {
      showMessage(error.message || "경로 검색 중 오류가 발생했습니다.", true);
    }
  } finally {
    routeButton.disabled = false;
    routeController = null;
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return entities[character];
  });
}

routeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  findRoute();
});
