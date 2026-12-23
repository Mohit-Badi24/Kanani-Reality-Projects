import User from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parsePaginationParams } from '../utils/pagination.js';

const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const getAllUsers = asyncHandler(async (req, res) => {
  const { role, search } = req.query;
  const { page, limit, skip } = parsePaginationParams(req.query, {
    defaultLimit: 10,
    maxLimit: 50,
  });

  const filter = {};
  if (role && role !== 'All') {
    if (!['user', 'admin'].includes(role)) {
      throw new ApiError(400, "Query parameter 'role' must be 'user' or 'admin'.");
    }
    filter.role = role;
  }

  if (typeof search === 'string' && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: regex }, { email: regex }];
  }

  const [users, filteredTotal, roleSummary] = await Promise.all([
    User.find(filter)
      .select('name email role createdAt')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .maxTimeMS(5000)
      .lean(),
    User.countDocuments(filter).maxTimeMS(5000),
    User.aggregate([
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          adminCount: { $sum: { $cond: [{ $eq: ['$role', 'admin'] }, 1, 0] } },
          userCount: { $sum: { $cond: [{ $eq: ['$role', 'user'] }, 1, 0] } },
        },
      },
    ]).option({ maxTimeMS: 5000 }),
  ]);

  const summary = roleSummary[0] || {};

  res.status(200).json({
    success: true,
    users,
    pagination: {
      total: filteredTotal,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
    },
    stats: {
      totalUsers: summary.totalUsers || 0,
      adminCount: summary.adminCount || 0,
      userCount: summary.userCount || 0,
    },
  });
});
