import { RESPONDER_ROLES } from '../models/User.js';

/**
 * Restricts route access to users whose role is in allowedRoles.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'You do not have permission to perform this action.',
      });
    }

    next();
  };
}

/**
 * Ensures responder/donor accounts have been approved by an Admin
 * before they can access live alerts or dispatch actions.
 */
export function requireVerifiedResponder(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
  }

  if (!RESPONDER_ROLES.includes(req.user.role)) {
    return res.status(403).json({
      success: false,
      message: 'This action is restricted to responder accounts.',
    });
  }

  if (!req.user.isVerified || req.user.verificationStatus !== 'approved') {
    return res.status(403).json({
      success: false,
      message: 'Your responder account is pending Admin verification.',
    });
  }

  next();
}
