module.exports = {
	preset: 'ts-jest',
	testEnvironment: 'node',
	roots: ['<rootDir>/tests'],
	moduleNameMapper: { '^api/(.*)$': '<rootDir>/api/$1' },
};
