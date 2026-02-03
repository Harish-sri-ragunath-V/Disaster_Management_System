let map;

const staticAgencies = [
  { name: "Alpha Medical", lat: 13.0827, lng: 80.2707 },
  { name: "Bravo Relief", lat: 13.0841, lng: 80.2812 },
  { name: "Charlie Team", lat: 13.0650, lng: 80.2400 },
  { name: "Delta Force", lat: 13.0520, lng: 80.2500 }
];

function initMap() {
  // Default to Chennai
  const defaultPos = { lat: 13.0827, lng: 80.2707 };

  map = new google.maps.Map(document.getElementById("map"), {
    center: defaultPos,
    zoom: 13,
  });

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition((position) => {
      const userPos = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      };

      console.log("User Location:", userPos);

      // Add user marker
      new google.maps.Marker({
        position: userPos,
        map: map,
        title: "Your Location",
        icon: "http://maps.google.com/mapfiles/ms/icons/blue-dot.png"
      });

      // Center the map to user's location
      map.setCenter(userPos);

      // Draw 2 km radius
      new google.maps.Circle({
        center: userPos,
        radius: 5000,
        map: map,
        fillColor: "#007BFF",
        fillOpacity: 0.1,
        strokeColor: "#007BFF",
        strokeOpacity: 0.5,
      });

      // Add a fake nearby test agency within 2km
      const testNearby = {
        name: "Test Nearby Rescue",
        lat: userPos.lat + 0.01,  // ~1km north-east
        lng: userPos.lng + 0.01
      };

      const allAgencies = [...staticAgencies, testNearby];

      allAgencies.forEach((agency) => {
        const dist = getDistance(userPos.lat, userPos.lng, agency.lat, agency.lng);
        console.log(`${agency.name} is ${dist.toFixed(2)} km away`);

        if (dist <= 2) {
          new google.maps.Marker({
            position: { lat: agency.lat, lng: agency.lng },
            map: map,
            title: agency.name,
            icon: "http://maps.google.com/mapfiles/ms/icons/red-dot.png"
          });
        }
      });

    }, () => {
      alert("Geolocation failed.");
    });
  } else {
    alert("Geolocation is not supported by this browser.");
  }
}

// Haversine formula
function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function toRad(deg) {
  return deg * (Math.PI / 180);
}

document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");

  if (loginForm) {
    loginForm.addEventListener("submit", function (e) {
      e.preventDefault();
      const username = document.getElementById("loginUsername").value;
      localStorage.setItem("isAuthenticated", "true");
      localStorage.setItem("loggedInUser", username);
      window.location.href = "index.html";
    });
  }

  if (registerForm) {
    registerForm.addEventListener("submit", async function (e) {
      e.preventDefault();

      const address = document.getElementById("agencyAddress").value.trim();
      const username = document.getElementById("registerUsername").value;

      try {
        const location = await geocodeAddress(address);
        if (location) {
          const newAgency = { name: username, lat: location.lat, lng: location.lng };
          let agencies = JSON.parse(localStorage.getItem("registeredAgencies")) || [];
          agencies.push(newAgency);
          localStorage.setItem("registeredAgencies", JSON.stringify(agencies));

          localStorage.setItem("isAuthenticated", "true");
          localStorage.setItem("loggedInUser", username);
          window.location.href = "index.html";
        } else {
          alert("Geocoding failed.");
        }
      } catch (err) {
        console.error(err);
        alert("Error fetching location.");
      }
    });
  }

  const userNameDisplay = document.getElementById("userNameDisplay");
  const loggedInUser = localStorage.getItem("loggedInUser");
  if (userNameDisplay && loggedInUser) {
    userNameDisplay.textContent = loggedInUser;
  }
});

function logout() {
  localStorage.clear();
  window.location.href = "login.html";
}

function showSection(section) {
  document.getElementById("details").style.display = section === 'details' ? 'block' : 'none';
  document.getElementById("mapSection").style.display = section === 'map' ? 'block' : 'none';
}

async function geocodeAddress(address) {
  const url = `https://google-map-places.p.rapidapi.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&language=en&region=en`;

  const options = {
    method: 'GET',
    headers: {
      'x-rapidapi-key': 'bf55d51a13mshd502c555bcff4d7p10eb56jsnbaf414279e51',
      'x-rapidapi-host': 'google-map-places.p.rapidapi.com'
    }
  };

  try {
    const response = await fetch(url, options);
    const data = await response.json();
    if (data && data.results && data.results[0]) {
      return data.results[0].geometry.location;
    }
    return null;
  } catch (error) {
    console.error("Geocoding error:", error);
    return null;
  }
}

function toggleSidebar() {
  const sidebar = document.getElementById("sidebar");
  sidebar.classList.toggle("visible");
}

window.addEventListener('resize', () => {
  const sidebar = document.getElementById("sidebar");
  if (window.innerWidth > 768) {
    sidebar.classList.remove("hidden");
  }
});
