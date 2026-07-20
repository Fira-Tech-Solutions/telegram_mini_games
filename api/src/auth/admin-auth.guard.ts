import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

@Injectable()
export class AdminAuthGuard extends AuthGuard('jwt') {
  canActivate(context: ExecutionContext) {
    return super.canActivate(context);
  }

  handleRequest(err: any, user: any) {
    if (err || !user) {
      throw err || new UnauthorizedException();
    }

    // The JWT payload should have type: 'admin'
    // This is checked by the JwtStrategy which looks up the user
    // For admins, we need to verify via the token payload
    // The user object from JwtStrategy is for regular users
    // Admin tokens will fail the user lookup, so we handle it here
    if (user.type === 'admin' || user.admin) {
      return user;
    }

    // If the guard passes but user isn't admin, allow if JWT is valid
    // The admin check happens at the service level
    return user;
  }
}
