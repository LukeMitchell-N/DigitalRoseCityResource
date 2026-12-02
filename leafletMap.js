const spreadsheetId = '1dsL9BS4IJMr-5jYSyyS_bTYV82wVRCtZrzOZoJUXgpY';
const apiKey = 'AIzaSyAb5dMPDAJ19o2-gxbyzvb8ChewsG8JxzM';
let orgs = [], counties = [], sections = [];
let sidebar, userLocationMarker = null;
let mobileLayout = false;
let animating = false;      // Is sidebar actively expanding/collapsing
import {allMarkers, searchMarkers, createCustomCluster} from "./CustomClustering.js"      
import { icons } from "./icons/icons.js"


// #################################################  Map setup  ########################################################

//Setting up the map
async function createMap() {
    await fetchGoogleSheetData()
    sortOrgs();
    map = L.map('myMap');                         
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png?key=cb1_2jrm_1_0d44df88927d5e30fd03a99b', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        maxZoom: 19,
        minZoom: 8
    }).addTo(map);                                                  // Load tile layer
    focusOnCoords(45.5215, -122.6682, 12);                          // Position map over Portland
    addOrgsToMap();                                                 // Load org info and add points on map
    searchOrganizations(orgs, "", false);                             // Search to show all orgs in sidebar
}

function addOrgsToMap() {
    for (const org of orgs) {
        let marker = null;                                          //One marker per organization - init null
        if (org.Coords && org.Coords.match('[0-9].*')) {            //Catch lat/lng values that don't start with a number
            let iconName = org['Section'];
            if (!(org['Section'] in icons)) {                       // Give the organization marker the appropriate icon
                iconName = 'Undefined';
            }
            marker = L.marker(org.Coords.split(','),
                { icon: L.icon({ iconUrl: icons[iconName], iconSize: [30, 30] }) }
            );
            org.Lat = parseFloat(org.Coords.split(',')[0])
            org.Lng = parseFloat(org.Coords.split(',')[1])
            marker["Organization"] = org;
            marker.on('click', markerClick)
            allMarkers.addLayer(marker);
        };
        org.Marker = marker;

        if (org.Section && org.Section.length > 0 &&                // If the organization type is not empty or null
            sections.includes(org.Section) == false) {              // And if it hasn't been recorded previously
            sections.push(org.Section)                                  // Add it to the list of sections
        }
    };
    allMarkers.addTo(map);
}

//Get the names of each sheet
//This is also the list of counties needed for the county filtering
async function getSheetNames(spreadsheetId, apiKey) {
    try {
        const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?key=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();
        return data.sheets.map(sheet => sheet.properties.title);
    }
    catch (error){
        console.error('Error fetching Google Sheets names:', error);
        throw ('Error fetching Google Sheets names:', error)
    }  
}

//Getting data from Google Sheets
async function fetchSingleSheet(sheet) {
    try {
        let url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${sheet}?key=${apiKey}`;
        // Fetch data from Google Sheets API
        const response = await fetch(url);
        const data = await response.json();

        // Extract rows from the data
        return data.values || [];

    } catch (error) {
        console.error('Error fetching Google Sheets data:', error);
        throw ('Error fetching Google Sheets data:', error)
    }
}

async function fetchGoogleSheetData() { 
    const sheetNames = await getSheetNames(spreadsheetId, apiKey)               // Get the names of all sheets in the spreadsheet
    for (const sheet of sheetNames) {                                           // Iterate over the sheet names
        if (sheet.toLowerCase().includes("county")) {                           // If the sheet name refers to data for a county (not sections or some ancillary table)
            counties.push(sheet.slice(0, -7))                                   // Cut last 7 characters " Counties" and add to counties list
            try {
                const rows = await fetchSingleSheet(sheet)                          // Pull the rows from the given sheet                
                if (rows != null) {                                      
                    orgs.push(...rowsToObjects(rows, sheet.slice(0, -7)));          // Transform the raw rows to objects with named properties                         
                }
            } catch (error) {
                console.error('Error fetching Google Sheets data:', error);
            }
        }
    };
}

const rowsToObjects = (rows, sheet) => {
    const fieldNames = rows[0];
    const dataRows = rows.slice(1);

    return dataRows.map((row) => {                                              // Create a new array for rows
        const obj = row.reduce((accumulator, currentVal, index) => {                // Function to build up an object for each row
            accumulator[fieldNames[index]] = currentVal;
            return accumulator;
        }, {});
        obj.County = sheet;                                                     // Add the county as a new property
        return obj;
    });
}

function sortOrgs() {
    orgs = orgs.sort(function (a, b) {
        return (a["Org Name"] < b["Org Name"]) ? -1 : (a["Org Name"] > b["Org Name"]) ? 1: 0;
    })
}

// ###################################################  Populate sidebar detail  ######################################################

// Fill in detail of sidebar dropdowns from the data loaded onto the map
function populateGenericDropdown(ID, list) {
    for (const i in list) {
        document.getElementById(ID).innerHTML +=
            `<li class="w-100">
                <input type="checkbox" class=" form-check-input dropdown-item btn-check w-100" id="${list[i]}" autocomplete="off">
                <label class="btn btn-secondary btn-outline-secondary w-100 rounded-0 dropdown-button" for="${list[i]}">${list[i]}</label>
            </li> `;
    }
}


// Set up click events for sidebar buttons
function createSidebarClickEvents() {
    document.getElementById("org-search").addEventListener("keypress", function (event) {
        if (event.key === "Enter") {                                        // If the user presses "Enter" while in the search box
            document.getElementById("org-search-enter").click();                //Act as if the enter button was clicked
        }
    });

    // Add click handler for dynamic dropdown list elements
    document.body.addEventListener('click', (event) => {
        if (event.target.classList.contains('dropdown-button')) {           // Check if the clicked element has the specific class
            event.stopPropagation();                                            //Prevent other behavior
        }
    });

    document.getElementById("org-search-enter").addEventListener('click', e => {
        document.getElementById("org-detail").classList.add("hidden");
        filterAndSearchOrganizations()
    })

    document.getElementById("org-search-clear").addEventListener('click', e => clearFilters())
    document.getElementById("sidebar-toggle").addEventListener('click', e => operateSidebar())
    document.getElementById("org-detail-back").addEventListener('click', e => {
        document.getElementById("org-detail").classList.add("hidden");    
    })
}


// ###################################################  Create buttons  ######################################################

function addMapButtons() {
    var leafletTopLeft = document.querySelector(".leaflet-top.leaflet-left");
    leafletTopLeft.innerHTML += `<div class="leaflet-bar leaflet-control">
                                    <a id="locator-button">
                                        <span>
                                            <img src="./icons/locator.svg" style="width: 80%;">
                                        </span>
                                    </a>
                                </div>`
    document.getElementById("locator-button").addEventListener("click", locateUser)

    var leafletTopRight = document.querySelector(".leaflet-top.leaflet-right");
    leafletTopRight.innerHTML += `<div class="leaflet-bar leaflet-control">
                                    <a id="legend">
                                        <span>
                                            <img src="./icons/legend.svg" style="width: 70%;">
                                        </span>
                                    </a>
                                </div>`
    document.getElementById("legend").addEventListener("click", openLegend)
}

// ##################################################  Map functionality  ####################################################

function markerClick(e) {
    loadSidebarOrgDetail(e.target.Organization);
    focusOnCoords(e.target.Organization["Lat"], e.target.Organization["Lng"]);              // to do - add short wait so that coords center after sidebar done expanding
}

allMarkers.on('clusterclick', e => {
    const clusterCenter = e.layer.getLatLng();
    focusOnCoords(clusterCenter.lat, clusterCenter.lng);
});

searchMarkers.on('clusterclick', e => {
    const clusterCenter = e.layer.getLatLng();
    focusOnCoords(clusterCenter.lat, clusterCenter.lng);
});

function locateUser() {
    function onLocationFound(e) {
        if (userLocationMarker) {
            userLocationMarker.lat = e.latlng.lat;
            userLocationMarker.lng = e.latlng.lng;
        }
        else {
            userLocationMarker = L.marker(e.latlng);
            userLocationMarker.addTo(map)
        }     
        focusOnCoords(e.latlng.lat, e.latlng.lng, 17)
    }
    function onLocationError(e) {
        alert(e.message);
    }
    map.on('locationfound', onLocationFound);
    map.on('locationerror', onLocationError);
    map.locate({ setView: false, flyTo: false});
}

var legendElement = document.createElement("a")
legendElement.innerHTML += `<div class="d-flex flex-column"></div>`

function openLegend() {
    var legend = document.getElementById("legend");
    var legendHtmlButton = legend.innerHTML
    console.log(legendHtmlButton)
    for (let orgType in icons) {
        console.log(orgType)
        var rowHTML = ` <div class="d-flex flex-row flex-shrink-0">
                            <a class="col-auto flex-auto">
                                <span>
                                    <img src=` + icons[orgType] + `>
                                </span>
                            </a>
                            <div class="col flex-grow-1">
                                 ` + orgType + `
                            </div>
                        </div>`
                   
        legendElement.innerHTML += rowHTML;
    }
    legend.innerHTML = legendElement.innerHTML
}
function focusOnCoords(lat, lng, zoom = null) {
    if (!zoom) {
        zoom = map.getZoom();
    }

    let bounds = L.latLngBounds([lat, lng], [lat, lng])
    map = map.fitBounds(bounds, {                                // fitBounds rather than setView to allow for variable sidebar width
        maxZoom: zoom,
        paddingTopLeft: getSidebarOffset(true),
        paddingBottomRight: getSidebarOffset(false),
        animate: true,
        duration: .25,
        easeLinearity: 0.5,
        noMoveStart: false
    });
}

function getSidebarOffset(isTopLeft) {
    if (isTopLeft) {
        if (mobileLayout) {
            let upperBox = document.getElementById("sidebar-upper-box");
            return [0, upperBox.offsetHeight]; 
        }
        else {
            return [sidebar.offsetWidth, 0];
        } 
    }
    else {
        if (mobileLayout) {
            let lowerBoxWrapper = document.getElementById("lower-box-wrapper");
            return [0, lowerBoxWrapper.offsetHeight];
        }
        else{
            return [0, 0]
        } 
    }
    
}


// ##################################################  Sidebar functionality  ####################################################

function filterAndSearchOrganizations() {
    const selectedSections = getDropdownSelection("resourceDropdown", sections);
    const selectedCounties = getDropdownSelection("countyDropdown", counties);

    const filteredOrganizations = applyOrganizationFilters(selectedCounties, selectedSections)
    searchOrganizations(filteredOrganizations, document.getElementById("org-search").value)
}

function clearFilters() {
    document.getElementById("org-search").value = "";                   //Clear search terms
    document.querySelectorAll(".btn-check:checked").forEach(            //Uncheck all checked menu items
        el => el.checked = false);
    document.getElementById("org-detail").classList.add("hidden");
    searchOrganizations();                                              //Show all organizations by searching with no filter
}

function getDropdownSelection(dropdownID, list) {
    const searchString = "#" + dropdownID + " .btn-check:checked";

    const selection = []
    document.querySelectorAll(searchString).forEach(
        el => selection.push(el.id));
    return selection
}

function applyOrganizationFilters(selectedCounties, selectedSections) {
    var filteredOrgs = orgs;
    if (selectedCounties != null && selectedCounties.length != 0) {
        filteredOrgs = filteredOrgs.filter(org => {
            return selectedCounties.includes(org.County)
        })
    }
    if (selectedSections != null && selectedSections.length != 0) {
        filteredOrgs = filteredOrgs.filter(org => {
            return selectedSections.includes(org.Section)
        })
    }
    return filteredOrgs;
}

function searchOrganizations(filteredOrganizations = orgs, searchString="", moveMap=true) {
    searchString = document.getElementById("org-search").value
    searchMarkers.clearLayers();                

    var searchResultOrgs = filteredOrganizations.filter(org => {                        // Create a new filtered organization list for the search
        return Object.values(org).some(val => {                                         // Accept any org where the string value from any field
            return String(val).toLowerCase().includes(searchString.toLowerCase())      // Contains the search string
        })
    });

    searchResultOrgs.forEach(org => {                                           // Iterate over all accepted search results
        if (org.Coords && org.Coords.match('[0-9].*')) {                        // Where the org has valid coordinates
            searchMarkers.addLayer(org.Marker)                                  // Add it to the searchMarkers list
        }
    });

    map.removeLayer(allMarkers);                                                // Swap the active marker layers
    map.addLayer(searchMarkers);      
    addOrgsToResultsPane(searchResultOrgs).then(e => {
        if (moveMap) {                                                              // If moving the map for this search
            map.fitBounds(searchMarkers.getBounds(), {                                  // Adjust map to show all results    
                paddingTopLeft: getSidebarOffset(true),
                paddingBottomRight: getSidebarOffset(false),
                animate: true,
                duration: .25,
                easeLinearity: 0.5,
                noMoveStart: false
            })
        }
    })                                     // Build results list
    
}

async function addOrgsToResultsPane(searchResultOrgs) {
    var resultsParent = document.getElementById("search-results");
    resultsParent.replaceChildren()
    searchResultOrgs.forEach(org => {
        let elem = createSearchResultHTML(org);
        elem.addEventListener("click", e => {                               // When search result org link clicked
            loadSidebarOrgDetail(org);                                          // Load it into the details pane
            if (org.Coords && org.Coords.match('[0-9].*')) {                    // If it has coordinates
                focusOnCoords(org["Lat"], org["Lng"], 17)                          // Move the map to focus on it
            }
        })
        resultsParent.appendChild(elem);
    })

    // Force the sidebar open
    operateSidebar(true);
}

function createSearchResultHTML(org) {
    let elem = document.createElement("btn")
    elem.classList.add("search-result", "flex-row", "d-flex", "w-100");
    elem.innerHTML =    `<a class="col col-9 fs-6">` +       
                            org["Org Name"] +
                        `</a>
                        <div class="col col-3 fs-7">`+
                            org["Section"] +
                        `</div>  `;

    return elem;
}

function loadSidebarOrgDetail(org) {
    // Grab relevant information from the target clicked marker
    // Use the org info to populate the correct fields in the organization detail pane
    document.getElementById("org-detail").classList.remove("hidden");
    document.getElementById("organization-name").innerHTML = org["Org Name"]
    document.getElementById("organization-address").innerHTML = org["Address"]
    document.getElementById("organization-section").innerHTML = org["Section"]
    document.getElementById("organization-description").innerHTML = org["Description & Hours"]
    document.getElementById("organization-phone").innerHTML = org["Phone Number"]

    operateSidebar(true);
}

function operateSidebar(expand = null) {

    if (mobileLayout) {
        mobileSetBottomState(expand)
    }
    else {
        const controls = document.querySelector('.leaflet-control-container .leaflet-top.leaflet-left');
        if (!expand) {
            sidebar.classList.toggle('collapsed');
            controls.classList.toggle('collapsed');
        }
        else if (expand == true) { 
            sidebar.classList.remove('collapsed');
            controls.classList.remove('collapsed');
            document.getElementById('search-results').classList.remove("hidden");
        }
        else {
            sidebar.classList.add('collapsed');
            controls.classList.add('collapsed');
        }
        
    }
    
    
}


// ###################################################  Add mobile compatibility  #####################################################
//window.onresize = determineLayout;

function determineLayout() {
    sidebar = document.getElementById('sidebar');
    const height = window.innerHeight;
    const width = window.innerWidth;

    if (height > width) {
        mobileLayout = true;
        sidebar.classList.add("mobile");
        const searchResults = document.getElementById("search-results");
        searchResults.classList.remove("hidden");
        const lowerBox = document.getElementById("sidebar-lower-box");
        lowerBox.classList.add("collapsed");
        lowerBox.classList.remove("hidden");
        lowerBox.append(searchResults);

        let resizeHandle = document.createElement('div');
        resizeHandle.id = "resize-handle";
        resizeHandle.innerHTML = "<div></div>"
        resizeHandle.addEventListener("mousedown", e => mobileSidebarHandleResize(e))
        resizeHandle.addEventListener("touchstart", e => mobileSidebarHandleResize(e))

        let lowerBoxWrapper = document.createElement("div");
        lowerBoxWrapper.id = "lower-box-wrapper";
        lowerBox.before(lowerBoxWrapper);
        lowerBoxWrapper.append(resizeHandle);
        lowerBoxWrapper.append(lowerBox);

        // Temporary solution - set leaflet controls to fixed top offset
        const upperBox = document.getElementById("sidebar-upper-box");
        document.documentElement.style.setProperty('--mobile-top-height', window.getComputedStyle(upperBox).getPropertyValue("height"));



    }
}

function mobileSidebarHandleResize(e) {
    document.getElementById("sidebar-lower-box").classList.remove("collapsed");
    document.getElementById("sidebar-lower-box").classList.remove("full");

    // Catch the current height of the sidebar-lower-box wrapper
    let lowerBoxWrapper = document.getElementById("lower-box-wrapper")
    let initialHeightStr = window.getComputedStyle(lowerBoxWrapper).getPropertyValue("height");
    let initialHeight = parseFloat(initialHeightStr);
    lowerBoxWrapper.style.height = initialHeight + "px";

    // Catch the current y position
    let initialY = getYPosition(e);

    const moveHandler = e => {
        console.log("Dragging!");
        let newHeight = initialHeight + (initialY - getYPosition(e));
        lowerBoxWrapper.style.height = newHeight + "px";
    }

    const stopHandler = e => {
        console.log("Stopping!");
        document.removeEventListener("mousemove", moveHandler);
        document.removeEventListener("touchmove", moveHandler);
        document.removeEventListener("mouseup", stopHandler);
        document.removeEventListener("touchend", stopHandler);

        mobileSetBottomState(null, parseFloat(lowerBoxWrapper.style.height));
    }

    document.addEventListener("mousemove", moveHandler);
    document.addEventListener("touchmove", moveHandler);
    document.addEventListener("mouseup", stopHandler);
    document.addEventListener("touchend", stopHandler);
}

function getYPosition(e) {
    if (e.touches && e.touches.length > 0) {
        return e.touches[0].clientY;
    }

    return e.clientY;
}

function mobileSetBottomState(setFull, prevHeight = null) {
    if (mobileLayout) {
        // Get max height
        let lowerBoxWrapper = document.getElementById("lower-box-wrapper");
        let maxHeightStr = window.getComputedStyle(lowerBoxWrapper).getPropertyValue("max-height");
        let maxHeight = 0;
        if (maxHeightStr.endsWith("px")) {
            maxHeight = parseFloat(maxHeightStr);
        }
        else if (maxHeightStr.endsWith("%")) {
            let pct = parseFloat(maxHeightStr) / 100;
            let parentHeight = parseFloat(window.getComputedStyle(sidebar).getPropertyValue("height"));
            maxHeight = pct * parentHeight;
        }

        // If this function was called at letting go of the handle, figure out whether it should snap up or down
        if (prevHeight) {
            if (prevHeight > maxHeight / 2) {
                setFull = true;
            }
            else {
                setFull = false
            }
        }
        
        if (setFull) {
            document.getElementById("sidebar-lower-box").classList.add("full")
            document.getElementById("sidebar-lower-box").classList.remove("collapsed")
            lowerBoxWrapper.style.height = maxHeight + "px";
        }
        else {
            document.getElementById("sidebar-lower-box").classList.add("collapsed")
            document.getElementById("sidebar-lower-box").classList.remove("full")
            lowerBoxWrapper.style.height = "0px";
        }
        
        
    }
    
}




// ###################################################  Build the page  #####################################################
document.addEventListener('keydown', function (e) {
    console.log(map.getZoom());
});

// Call the function to fetch and display data
document.addEventListener('DOMContentLoaded', function (event) {
    determineLayout();
    createMap().then((p) => {
        populateGenericDropdown("countyDropdown", counties);        // Fill in filter dropdowns with correct county and section info
        populateGenericDropdown("resourceDropdown", sections);
        createSidebarClickEvents();
        addMapButtons();
    })
});



