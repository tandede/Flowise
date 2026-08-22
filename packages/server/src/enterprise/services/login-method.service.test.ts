import { getRunningExpressApp } from '../../utils/getRunningExpressApp'
import { LoginMethodService } from './login-method.service'

jest.mock('../../utils/getRunningExpressApp', () => ({
    getRunningExpressApp: jest.fn()
}))

jest.mock('../utils/encryption.util', () => ({
    decrypt: jest.fn(),
    encrypt: jest.fn()
}))

jest.mock('./user.service', () => ({
    UserService: jest.fn(),
    UserErrorMessage: { USER_NOT_FOUND: 'User Not Found' }
}))

jest.mock('./organization.service', () => ({
    OrganizationService: jest.fn(),
    OrganizationErrorMessage: { ORGANIZATION_NOT_FOUND: 'Organization Not Found' }
}))

describe('LoginMethodService', () => {
    it('rolls back an active transaction when creating a login method fails', async () => {
        const saveError = new Error('save failed')
        const queryRunner = {
            connect: jest.fn().mockResolvedValue(undefined),
            startTransaction: jest.fn().mockResolvedValue(undefined),
            commitTransaction: jest.fn().mockResolvedValue(undefined),
            rollbackTransaction: jest.fn().mockResolvedValue(undefined),
            release: jest.fn().mockResolvedValue(undefined),
            isTransactionActive: true,
            isReleased: false,
            manager: {
                create: jest.fn().mockReturnValue({ name: 'google' }),
                save: jest.fn().mockRejectedValue(saveError)
            }
        }

        ;(getRunningExpressApp as jest.Mock).mockReturnValue({
            AppDataSource: {
                createQueryRunner: jest.fn().mockReturnValue(queryRunner)
            }
        })

        const service = new LoginMethodService()
        ;(service as any).userService = {
            readUserById: jest.fn().mockResolvedValue({ id: 'user-id' })
        }
        ;(service as any).organizationService = {
            readOrganizationById: jest.fn().mockResolvedValue({ id: 'organization-id' })
        }
        jest.spyOn(service, 'encryptLoginMethodConfig').mockResolvedValue('encrypted-config')

        await expect(
            service.createLoginMethod({
                name: 'google',
                config: '{}',
                createdBy: 'user-id',
                organizationId: 'organization-id'
            })
        ).rejects.toBe(saveError)

        expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1)
        expect(queryRunner.release).toHaveBeenCalledTimes(1)
    })

    it('does not attempt a rollback when creating a login method fails before the transaction starts', async () => {
        const lookupError = new Error('lookup failed')
        const queryRunner = {
            connect: jest.fn().mockResolvedValue(undefined),
            startTransaction: jest.fn().mockResolvedValue(undefined),
            commitTransaction: jest.fn().mockResolvedValue(undefined),
            rollbackTransaction: jest.fn().mockRejectedValue(new Error('transaction not started')),
            release: jest.fn().mockResolvedValue(undefined),
            isTransactionActive: false,
            isReleased: false,
            manager: {
                create: jest.fn(),
                save: jest.fn()
            }
        }

        ;(getRunningExpressApp as jest.Mock).mockReturnValue({
            AppDataSource: {
                createQueryRunner: jest.fn().mockReturnValue(queryRunner)
            }
        })

        const service = new LoginMethodService()
        ;(service as any).userService = {
            readUserById: jest.fn().mockRejectedValue(lookupError)
        }

        await expect(
            service.createLoginMethod({
                name: 'google',
                config: '{}',
                createdBy: 'user-id',
                organizationId: 'organization-id'
            })
        ).rejects.toBe(lookupError)

        expect(queryRunner.startTransaction).not.toHaveBeenCalled()
        expect(queryRunner.rollbackTransaction).not.toHaveBeenCalled()
        expect(queryRunner.release).toHaveBeenCalledTimes(1)
    })
})
