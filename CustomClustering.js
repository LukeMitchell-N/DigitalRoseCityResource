export let allMarkers = L.markerClusterGroup({
    maxClusterRadius: dynamicClusterRadius,
    showCoverageOnHover: false,
    iconCreateFunction: createCustomCluster,
    //spiderfyOnMaxZoom: true,
    //spiderfyOnEveryZoom: true,
});

export let searchMarkers = L.markerClusterGroup({
    maxClusterRadius: dynamicClusterRadius,
    showCoverageOnHover: false,
    iconCreateFunction: createCustomCluster,
    //spiderfyOnMaxZoom: true,
    //spiderfyOnEveryZoom: true,
});

var zoomSwitchPointMarker = 15;
var zoomStartDynamic = 9;
var largestRadius = 200;
var smallestRadius = 10;
var smallestPointSize = 30;
function dynamicClusterRadius(zoom) {

    // Gradually decrease radius for clustering as zoom increases.
    var radius = (largestRadius - smallestRadius) - (largestRadius * (zoom - zoomStartDynamic) / (zoomSwitchPointMarker - zoomStartDynamic)) + smallestRadius;
    if (radius < smallestRadius) { radius = smallestRadius; }
    if (radius > largestRadius) { radius = largestRadius; } 

    //console.log(zoom);
    //console.log("Radius = ", radius);

    return radius;
}

//Custom version of default iconCreateFunction
export function createCustomCluster(cluster) {   
    let childCount = cluster.getChildCount();

    // Check if a marker cluster contains multiple entries at one coordinate point
    var oneLocation = checkIfClusterIsOneLocation(cluster);

    var markerCluster;
    if (oneLocation == true) {
        let multiIcon = './icons/marker.svg'
        markerCluster = new L.DivIcon({
            html: '<div><img src = "' + multiIcon + '" style="width: ' + smallestPointSize + 'px; height: ' + smallestPointSize + 'px;"><span>' + childCount + ' <span aria-label="markers"></span>',
            className: 'leaflet-marker-icon custom-cluster marker-cluster leaflet-zoom-animated leaflet-interactive',
            iconSize: smallestPointSize
        });
    }
    else {
        let ptSize = childCount > 0 ? getMaxDistanceToCenter(cluster, smallestPointSize, true) * 2 : smallestPointSize;
        markerCluster = new L.DivIcon({
            html: '<div><span>' + childCount + ' <span aria-label="markers"></span>' + '</span></div>',
            className: 'marker-cluster',
            iconSize: new L.Point(ptSize, ptSize)
        });
    }

    return markerCluster;
}

function getMaxDistanceToCenter(cluster, smallestPtSize, screenMeasurements) {

    // Get center point of cluster 
    let clusterMapCenter = cluster.getBounds().getCenter()
    let clusterScreenCenter = map.latLngToContainerPoint(clusterMapCenter);

    // Get latitude longitude of all points making up the bounding polygon of the points in this cluster
    var latlngs = L.polygon(cluster.getConvexHull()).getLatLngs()[0];

    // Convert the coordinate pairs to screen pixel positions
    var screenCoordinates = [];
    for (var i = 0; i < latlngs.length; i++) {
        screenCoordinates.push(map.latLngToContainerPoint(latlngs[i]));
    }

    var npoints = latlngs.length;
    let maxScreenDist = smallestPtSize/2;
    let maxMapDist = 0;
    for (let i = 0; i < npoints; i++) {
        let mapDist = clusterMapCenter.distanceTo(latlngs[i]);
        if (mapDist > maxMapDist) {
            maxMapDist = mapDist;
        }

        let screenDist = ((clusterScreenCenter.x - screenCoordinates[i].x) ** 2
            + (clusterScreenCenter.y - screenCoordinates[i].y) ** 2) ** .5;
        if (screenDist > maxScreenDist) {
            maxScreenDist = screenDist;
        }
        
    }
    if (screenMeasurements) {
        return maxScreenDist;
    }
    return maxMapDist;
    
}      

function checkIfClusterIsOneLocation(cluster) {
    let isOneLocation = true;

    var childCount = cluster.getChildCount();
    var coords = cluster.getAllChildMarkers().map(marker => marker["Organization"].Coords);
    for (var i = 0; i < childCount; i++) {
        if (coords[i] != coords[0]) {
            isOneLocation = false;
            break;
        }
    }

    // One additional check:
    // Check if the organizations in the cluster are very near to each other (< 5 m from cluster center)
    // In this case they are likely different rooms in the same building
    if (isOneLocation == false) {
        if (getMaxDistanceToCenter(cluster, 0, false) < 5) {
            isOneLocation = true;
        }
    }

    return isOneLocation;
}