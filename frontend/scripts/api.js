const API_BASE_URL = "http://127.0.0.1:8000";

const API_ENDPOINTS = {
    AUTH: {
        REGISTER_USER: `${API_BASE_URL}/api/auth/register/user`,
        REGISTER_CONSULTANT: `${API_BASE_URL}/api/auth/register/consultant`,
        LOGIN: `${API_BASE_URL}/api/auth/login`,
        REFRESH: `${API_BASE_URL}/api/auth/refresh`,
    },
    USERS: {
        LIST: `${API_BASE_URL}/api/users/`,
        ME: `${API_BASE_URL}/api/users/me`,
        BY_ID: (userId) => `${API_BASE_URL}/api/users/${userId}`,
        UPDATE: (userId) => `${API_BASE_URL}/api/users/${userId}`,
        DELETE: (userId) => `${API_BASE_URL}/api/users/${userId}`,
    },
    VEHICLES: {
        LIST: `${API_BASE_URL}/api/vehicles/`,
        CREATE: `${API_BASE_URL}/api/vehicles/`,
        BY_ID: (vehicleId) => `${API_BASE_URL}/api/vehicles/${vehicleId}`,
        UPDATE: (vehicleId) => `${API_BASE_URL}/api/vehicles/${vehicleId}`,
        DELETE: (vehicleId) => `${API_BASE_URL}/api/vehicles/${vehicleId}`,
        DECISION: (vehicleId) => `${API_BASE_URL}/api/vehicles/${vehicleId}/decision`,
        DOCUMENTS: (vehicleId) => `${API_BASE_URL}/api/vehicles/${vehicleId}/documents`,
        IMAGES: (vehicleId) => `${API_BASE_URL}/api/vehicles/${vehicleId}/images`,
        DELETE_DOCUMENT: (vehicleId, docType) =>
            `${API_BASE_URL}/api/vehicles/${vehicleId}/documents/${docType}`,
    },
    INSPECTIONS: {
        LIST: `${API_BASE_URL}/api/vehicle-inspections/`,
        MY_INSPECTIONS: `${API_BASE_URL}/api/vehicle-inspections/my-inspections`,
        BY_ID: (inspectionId) => `${API_BASE_URL}/api/vehicle-inspections/${inspectionId}`,
        CLAIM: (inspectionId) => `${API_BASE_URL}/api/vehicle-inspections/${inspectionId}/claim`,
        UNCLAIM: (inspectionId) => `${API_BASE_URL}/api/vehicle-inspections/${inspectionId}/unclaim`,
        CANCEL: (inspectionId) => `${API_BASE_URL}/api/vehicle-inspections/${inspectionId}/cancel`,
        SUBMIT_OR_UPDATE: (inspectionId) =>
            `${API_BASE_URL}/api/vehicle-inspections/${inspectionId}`,
        IMAGES: (inspectionId) => `${API_BASE_URL}/api/vehicle-inspections/${inspectionId}/images`,
        DELETE_IMAGE: (inspectionId, imageId) =>
            `${API_BASE_URL}/api/vehicle-inspections/${inspectionId}/images/${imageId}`,
    },
    LISTINGS: {
        LIST: `${API_BASE_URL}/api/listings/`,
        BY_ID: (listingId) => `${API_BASE_URL}/api/listings/${listingId}`,
        UPDATE: (listingId) => `${API_BASE_URL}/api/listings/${listingId}`,
    },
    TRANSACTIONS: {
        LIST: `${API_BASE_URL}/api/resale-transactions/`,
        CREATE: `${API_BASE_URL}/api/resale-transactions/`,
        UPDATE: (transactionId) => `${API_BASE_URL}/api/resale-transactions/${transactionId}`,
    },
};
