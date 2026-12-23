import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiResponse } from '../utils/ApiResponse.js';
import * as healthService from '../services/health.service.js';

/**
 * Health Check Controller
 * Thin controller mapping incoming request to health service and wrapping in ApiResponse
 */
export const checkHealth = asyncHandler(async (req, res) => {
  const healthData = await healthService.getSystemHealth();
  const statusCode = healthData.status === 'healthy' ? 200 : 503;

  return ApiResponse.success(
    res,
    healthData,
    healthData.status === 'healthy' ? 'StockFlow API is healthy and operational' : 'StockFlow API running in degraded state',
    statusCode
  );
});
